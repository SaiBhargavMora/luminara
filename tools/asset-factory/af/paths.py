"""Every path the factory uses, in one place."""
from pathlib import Path

FACTORY = Path(__file__).resolve().parent.parent          # tools/asset-factory
REPO = FACTORY.parent.parent                              # repo root
CONFIG = FACTORY / "config"
BLENDER_DIR = FACTORY / "blender"
LIBRARY = FACTORY / "library"                             # Sai's asset tree
MATERIALS = LIBRARY / "materials"                         # generated PBR sets
WORK = FACTORY / "work"                                   # scratch, gitignored
GENERATED = LIBRARY / "generated"                         # every run, gitignored
APPROVED = LIBRARY / "approved"                           # versioned, committed
REFERENCES = LIBRARY / "references"                       # concept images
MANIFEST = LIBRARY / "manifest.json"
QUEUE = WORK / "queue.json"
PAUSE_FLAG = WORK / "PAUSE"
GAME_PUBLIC = REPO / "public" / "assets" / "factory"      # what the game loads

for p in (WORK, GENERATED, APPROVED, REFERENCES, MATERIALS):
    p.mkdir(parents=True, exist_ok=True)
