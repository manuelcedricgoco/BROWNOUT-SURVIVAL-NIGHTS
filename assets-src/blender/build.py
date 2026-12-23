"""Runs inside Blender: blender --background --factory-startup --python assets-src/blender/build.py -- weapons zombies:dog

In a Blender with a window, for example over Blender MCP, `run("weapons")` does the same in a scene of its own.
"""

import importlib
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
sys.dont_write_bytecode = True


def run(name):
    """ "zombies:dog" builds one part of a file that makes several kits."""
    started = time.time()
    module, _, part = name.partition(":")
    importlib.import_module(module).build(*([part] if part else []))
    print(f"built {name} in {time.time() - started:.1f} s")


def fresh():
    """Forgets the modules, so that changes to them count without a restart."""
    for name in list(sys.modules):
        found = getattr(sys.modules[name], "__file__", None)
        if found and os.path.abspath(found).startswith(HERE) and name != __name__:
            del sys.modules[name]


if __name__ == "__main__" and "--" in sys.argv:
    try:
        for wanted in sys.argv[sys.argv.index("--") + 1 :]:
            run(wanted)
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
