"""Cooperative cancellation and shared-memory work within one music build."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, nullcontext
from contextvars import ContextVar
from functools import partial

from app import system
from track import parallel

_check = ContextVar("song_build_check", default=None)
_pool = ContextVar("song_build_pool", default=None)
_share = ContextVar("song_build_share", default=None)
_ahead = ContextVar("song_build_ahead", default=False)


@contextmanager
def checking(callback, share=None):
    """Call callback at checkpoints until the build exits. The server's CPU share belongs to this job alone."""
    token = _check.set(callback)
    cores = _share.set(share)
    try:
        yield
    finally:
        _share.reset(cores)
        _check.reset(token)


def checkpoint():
    """Give the server a chance to stop between expensive operations. Standalone exports have no callback."""
    callback = _check.get()
    if callback is not None:
        callback()


def limit():
    """CPU and available RAM limit, using the same headroom as the map generator."""
    return parallel.workers(share=_share.get())


@contextmanager
def workers(count, log=print):
    """Share the terrain arrays across NumPy jobs. Count the coordinating build thread in the budget."""
    if count <= 1:
        yield
        return
    pool = ThreadPoolExecutor(max_workers=count - 1, thread_name_prefix="Song scenery")
    token, ahead = _pool.set((pool, count - 1, log)), _ahead.set(False)
    try:
        yield
    finally:
        _ahead.reset(ahead)
        _pool.reset(token)
        pool.shutdown(wait=True, cancel_futures=True)


def _run(check, task):
    """Carry the stop callback to workers. Only the coordinator submits work, so workers never wait on each other."""
    with checking(check):
        checkpoint()
        return task()


def painted_ahead():
    """From here on background waits until its result is asked for: other processes paint it (songahead)."""
    _ahead.set(True)


def background(fn, *args):
    """Return a callable for the result of fn(*args), evaluated on demand in a serial build."""
    task = partial(fn, *args)
    state = _pool.get()
    if state is None or _ahead.get():
        return task
    pool, _, _ = state
    return pool.submit(_run, _check.get(), task).result


def ordered(fn, items):
    """Run independent items through the tile scheduler. Keep the input order for reproducible track files."""
    state = _pool.get()
    if state is None:
        return [fn(item) for item in items]
    pool, count, log = state
    work = list(items)
    results = [None] * len(work)
    check = _check.get()

    def submit(executor, index):
        return executor.submit(_run, check, partial(fn, work[index]))

    # The outer build owns this pool. A low-memory retry changes the number of admitted jobs,
    # leaving the shared arrays and the completed parts intact.
    jobs = parallel.budgeted(
        range(len(work)),
        count,
        system.free_ram_gb,
        parallel.GB_PER_WORKER,
        lambda n: nullcontext(pool),
        submit,
        lambda result: None,
        log,
    )
    for index, result in jobs:
        results[index] = result
    return results
