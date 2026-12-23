"""Hand the files of an installed track to Track Studio, which reads its KN5 and writes changed copies in the browser."""
from app import raceview, studioconvert, trackview

BLOCK = 1 << 20


def _root(ac, name):
    return raceview.installed_path(ac, name).parent


def listing(ac, name):
    """Paths, sizes and revisions of the installed track name in ac, with the build's list of its single objects.
    handed_on: the file goes into Studio's export of the track."""
    root = _root(ac, name)
    files = []
    for path in sorted(root.rglob("*")):
        if path.is_file():
            stat = path.stat()
            relative = path.relative_to(root).as_posix()
            files.append({"path": relative, "size": stat.st_size, "revision": trackview._revision(stat),
                          "handed_on": studioconvert.handed_on(relative)})
    return {"files": files, "objects": trackview._view_objects(trackview.list_of(str(root / (name + ".kn5"))))}


def opened(ac, name, path, revision):
    """File path of the installed track name, open for reading, and its size. Only files inside its folder, in that revision."""
    root = _root(ac, name).resolve()
    file = (root / path).resolve()
    if not file.is_relative_to(root) or not file.is_file():
        raise FileNotFoundError(path)
    stat = file.stat()
    if trackview._revision(stat) != revision:
        raise trackview.Unreadable("The installed track changed. Open it again.")
    return file.open("rb"), stat.st_size


def blocks(file, start, end):
    """Bytes start to end of an open file, a block at a time, so a KN5 of several GB is never held whole."""
    file.seek(start)
    while start < end and (block := file.read(min(BLOCK, end - start))):
        start += len(block)
        yield block
