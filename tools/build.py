r"""Build the files to install Church Presenter.

Makes, in the folder "Setup files":
  * Church Presenter Setup <version>.exe - the Setup wizard (Welcome, folder, Desktop icon, Install, Finish).
                                           Also used for automatic updates (published on GitHub by tools/release.py).
  * Church Presenter Portable.zip        - unzip anywhere (e.g. a flash drive) and double-click "Start Church Presenter.bat".
                                           Includes YOUR songs, pictures and own Bibles, to move everything to another laptop.

Both include their own small Python, so the other computer needs nothing else installed.
The Setup wizard needs Inno Setup 6 (free, https://jrsoftware.org/isinfo.php) on THIS computer.
Run:  "Make setup files.bat"  (or:  python tools/build.py)
"""
import os, shutil, subprocess, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")
PY_ZIP = os.path.join(TOOLS, "cache", "python-3.14.3-embed-amd64.zip")
OUT = os.path.join(ROOT, "Setup files")
STAGE = os.path.join(OUT, "_build", "Church Presenter")
SETUP_STAGE = STAGE   # the Setup takes the program and the songs from here (not your pictures or own Bibles)
APP_NAME = "Church Presenter"

SKIP_DIRS = {"__pycache__", "data", "tools", "Setup files", ".git"}


def copytree(src, dst):
    for base, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        rel = os.path.relpath(base, src)
        os.makedirs(os.path.join(dst, rel), exist_ok=True)
        for f in files:
            if f.endswith((".part", ".pyc")):
                continue
            shutil.copy2(os.path.join(base, f), os.path.join(dst, rel, f))


def copy_published_songs(dst):
    """Only the songs that are in Git. Songs added on this computer may be private (e.g. church account slides)."""
    out = subprocess.run(["git", "ls-files", "-z", "--", "songs"], cwd=ROOT, capture_output=True, check=True).stdout
    for rel in filter(None, out.decode("utf-8").split("\0")):
        src = os.path.join(ROOT, rel)
        if os.path.isfile(src):
            os.makedirs(os.path.dirname(os.path.join(dst, rel)), exist_ok=True)
            shutil.copy2(src, os.path.join(dst, rel))


def zip_folder(folder, zip_path, arc_root):
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for base, _, files in os.walk(folder):
            for f in files:
                full = os.path.join(base, f)
                z.write(full, os.path.join(arc_root, os.path.relpath(full, folder)))


def version():
    with open(os.path.join(ROOT, "app", "version.txt"), encoding="utf-8") as f:
        return f.read().strip()


def find_iscc():
    for base in (os.environ.get("LOCALAPPDATA", ""), os.environ.get("ProgramFiles(x86)", ""), os.environ.get("ProgramFiles", "")):
        for sub in (os.path.join("Programs", "Inno Setup 6"), "Inno Setup 6"):
            p = os.path.join(base, sub, "ISCC.exe")
            if base and os.path.isfile(p):
                return p
    return shutil.which("ISCC")


def build_setup(stage_dir=None):
    """Compile tools/installer/ChurchPresenter.iss into 'Church Presenter Setup <version>.exe'."""
    iscc = find_iscc()
    if not iscc:
        sys.exit("Inno Setup 6 is not installed. Get it free from https://jrsoftware.org/isdl.php and run this again.")
    v = version()
    r = subprocess.run([iscc, "/Q", f"/DAppVersion={v}", f"/DStageDir={stage_dir or SETUP_STAGE}", f"/DOutDir={OUT}",
                        os.path.join(TOOLS, "installer", "ChurchPresenter.iss")])
    exe = os.path.join(OUT, f"{APP_NAME} Setup {v}.exe")
    if r.returncode or not os.path.isfile(exe):
        sys.exit(f"Inno Setup could not build the Setup (exit code {r.returncode}).")
    return exe


def main():
    if not os.path.isfile(PY_ZIP):
        sys.exit("Missing " + PY_ZIP + " (the embeddable Python from python.org).")
    if os.path.isdir(os.path.join(OUT, "_build")):
        shutil.rmtree(os.path.join(OUT, "_build"))
    os.makedirs(STAGE)

    print("1/4  Copying the app...")
    os.makedirs(os.path.join(STAGE, "app"))
    shutil.copy2(os.path.join(ROOT, "app", "server.py"), os.path.join(STAGE, "app"))
    shutil.copy2(os.path.join(ROOT, "app", "ndi.py"), os.path.join(STAGE, "app"))
    shutil.copy2(os.path.join(ROOT, "app", "version.txt"), os.path.join(STAGE, "app"))
    copytree(os.path.join(ROOT, "app", "web"), os.path.join(STAGE, "app", "web"))
    copytree(os.path.join(ROOT, "app", "bibles"), os.path.join(STAGE, "app", "bibles"))
    copy_published_songs(STAGE)
    for part in ("backgrounds", "my bibles"):
        src = os.path.join(ROOT, part)
        if os.path.isdir(src):
            copytree(src, os.path.join(STAGE, part))
        else:
            os.makedirs(os.path.join(STAGE, part))
    for f in ("Start Church Presenter.bat", "HOW TO USE.txt"):
        shutil.copy2(os.path.join(ROOT, f), STAGE)

    print("2/4  Adding the app's own Python...")
    with zipfile.ZipFile(PY_ZIP) as z:
        z.extractall(os.path.join(STAGE, "python"))

    print("3/4  Making the portable zip...")
    portable = os.path.join(OUT, f"{APP_NAME} Portable.zip")
    zip_folder(STAGE, portable, APP_NAME)

    print("4/4  Making the Setup wizard (Inno Setup)...")
    setup_exe = build_setup()
    shutil.rmtree(os.path.join(OUT, "_build"), ignore_errors=True)
    mb = lambda p: f"{os.path.getsize(p) / 1048576:.0f} MB"
    print("\nDone. In the folder 'Setup files':")
    print(f"   {os.path.basename(setup_exe)}   ({mb(setup_exe)})")
    print(f"   {APP_NAME} Portable.zip   ({mb(portable)})")


if __name__ == "__main__":
    main()
