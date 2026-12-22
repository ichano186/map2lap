"""Which of our own code a function can reach, read from the source: the functions, classes and constants it names, theirs
in turn, and so on. songcache files a texture under it, so moving a house leaves the asphalt alone.

Whole modules would not do: almost every song module imports every other one in the end.
"""

import ast
import functools
from pathlib import Path


class Code:
    """The source under root as it is now, for the folders parts below it (packages). Later changes on disk do not count."""

    def __init__(self, root, parts):
        self.files, self.texts = {}, {}
        for part in parts:
            for file in sorted(Path(root, part).glob("*.py")):
                name = part if file.stem == "__init__" else f"{part}.{file.stem}"
                state = file.stat()
                self.files[name] = file, (state.st_size, state.st_mtime_ns)
                self.texts[name] = file.read_bytes()

    def changed(self):
        """Names of the modules whose file is another one by now, or gone."""
        result = set()
        for name, (file, before) in self.files.items():
            try:
                state = file.stat()
                if (state.st_size, state.st_mtime_ns) != before:
                    result.add(name)
            except OSError:
                result.add(name)
        return result

    def reach(self, module, name):
        """All (module, name) that the top-level name of module can reach, itself included. Pure."""
        found, open_ = set(), [(module, name)]
        while open_:
            at = open_.pop()
            if at not in found:
                found.add(at)
                open_ += self._named(*at)
        return found

    def source(self, module, name):
        """The statements that make name in module, without comments and layout. Pure."""
        return "\n".join(ast.dump(node) for node in self._module(module)[0].get(name, ()))

    def strings(self, module, name):
        """The text constants in the statements that make name. Pure."""
        return {node.value for part in self._module(module)[0].get(name, ()) for node in ast.walk(part)
                if isinstance(node, ast.Constant) and isinstance(node.value, str)}

    @functools.lru_cache(maxsize=None)
    def _module(self, module):
        """({top-level name: its statements}, {imported name: (module, name or None for the module itself)})."""
        made, imported = {}, {}
        for node in ast.parse(self.texts[module]).body:
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                imported |= self._imports(module, node)
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                made.setdefault(node.name, []).append(node)
            else:
                # A plain assignment belongs to its names. Any other statement may fill whatever it mentions.
                plain = isinstance(node, (ast.Assign, ast.AnnAssign))
                targets = node.targets if isinstance(node, ast.Assign) else [node.target] if plain else [node]
                inner = [n for t in targets for n in ast.walk(t)]
                names = {n.id for n in inner if isinstance(n, ast.Name)}
                names |= {n.name for n in inner if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))}
                for name in names:
                    made.setdefault(name, []).append(node)
                for n in inner:
                    if isinstance(n, (ast.Import, ast.ImportFrom)):
                        imported |= self._imports(module, n)
        return made, imported

    def _imports(self, module, node):
        """{local name: (module, name or None)} of an import statement, for our own modules only. Pure."""
        if isinstance(node, ast.Import):
            return {(a.asname or a.name): (a.name, None) for a in node.names if a.name in self.texts}
        base = node.module or ""
        if node.level:
            package = module if module in self._packages() else module.rpartition(".")[0]
            base = ".".join(filter(None, (package, base)))
        result = {}
        for a in node.names:
            inner = f"{base}.{a.name}"
            if inner in self.texts:
                result[a.asname or a.name] = inner, None
            elif base in self.texts:
                result[a.asname or a.name] = base, a.name
        return result

    @functools.lru_cache(maxsize=None)
    def _packages(self):
        return {name.rpartition(".")[0] for name in self.texts} | {name for name in self.texts if "." not in name}

    @functools.lru_cache(maxsize=None)
    def _named(self, module, name):
        """What the statements that make name mention, as [(module, name)]. A module used as a value counts whole."""
        if module not in self.texts:
            return []
        made, imported = self._module(module)
        if name not in made:
            # Handed on from another module, or made in a way the source does not show.
            if name in imported:
                other, inner = imported[name]
                return [(other, inner)] if inner else self._whole(other)
            return self._whole(module) if name else []
        result = []
        for part in made[name]:
            known = dict(imported)
            for node in ast.walk(part):
                if isinstance(node, (ast.Import, ast.ImportFrom)):
                    known |= self._imports(module, node)
            held = set()
            for node in ast.walk(part):
                if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id in known:
                    other, inner = known[node.value.id]
                    if inner is None:
                        held.add(node.value)
                        result.append((other, node.attr))
            for node in ast.walk(part):
                if not isinstance(node, ast.Name) or node in held:
                    continue
                if node.id in made:
                    result.append((module, node.id))
                elif node.id in known:
                    other, inner = known[node.id]
                    result += [(other, inner)] if inner else self._whole(other)
                elif node.id == "globals":
                    result += self._whole(module)
        return result

    def _whole(self, module):
        return [(module, name) for name in self._module(module)[0]] if module in self.texts else []
