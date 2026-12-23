"""Runs inside Blender: blender --background --factory-startup --python assets-src/blender/build.py -- walker arms:pistol"""

import importlib
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

names = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
try:
    for name in names:
        started = time.time()
        # "arms:pistol" builds one part of a file that makes several models.
        module, _, part = name.partition(":")
        importlib.import_module(module).build(*([part] if part else []))
        print(f"built {name} in {time.time() - started:.0f} s")
except Exception:
    import traceback

    traceback.print_exc()
    sys.exit(1)
