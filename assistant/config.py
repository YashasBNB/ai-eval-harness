"""Configuration loader for assistant and harness."""

import os
from pathlib import Path

import yaml
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")
DEFAULT_CONFIG_PATH = ROOT_DIR / "config.yaml"


def load_config(path: Path | None = None) -> dict:
    cfg_path = path or Path(os.getenv("CONFIG_PATH", DEFAULT_CONFIG_PATH))
    with cfg_path.open("r", encoding="utf-8") as f:
        cfg = yaml.safe_load(f)

    # Allow environment overrides without editing config.yaml
    if os.getenv("LLM_BASE_URL"):
        cfg["llm"]["base_url"] = os.environ["LLM_BASE_URL"]
    if os.getenv("LLM_MODEL"):
        cfg["llm"]["model"] = os.environ["LLM_MODEL"]
    return cfg


def get_data_dir() -> Path:
    return Path(os.getenv("DATA_DIR", ROOT_DIR / "data"))


def get_runs_dir() -> Path:
    return Path(os.getenv("RUNS_DIR", ROOT_DIR / "runs"))
