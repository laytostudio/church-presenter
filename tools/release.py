r"""Publish a new version of Church Presenter.

  python tools/release.py 2.0.1 "What is new in this version"

What it does:
  1. writes the new number into app/version.txt
  2. builds "Church Presenter Setup <version>.exe" (tools/build.py, needs Inno Setup 6)
  3. saves everything in Git: commit "Version <version>" and tag v<version>, then pushes to GitHub
  4. makes a GitHub Release with the Setup file attached

Every installed Church Presenter checks that GitHub Release (Settings > Help & About, and once a day by itself),
offers "Install version <version>", downloads the Setup and updates itself - nobody has to uninstall anything.
Needs: git, and the GitHub CLI "gh" logged in (gh auth login).
"""
import os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))


def run(*cmd, check=True, capture=False):
    print("   >", " ".join(cmd))
    r = subprocess.run(cmd, cwd=ROOT, text=True, capture_output=capture)
    if check and r.returncode:
        sys.exit(f"Stopped: {' '.join(cmd[:2])} failed.")
    return r.stdout.strip() if capture else r.returncode


def main():
    if len(sys.argv) < 2 or not re.fullmatch(r"\d+\.\d+\.\d+", sys.argv[1]):
        sys.exit('Usage: python tools/release.py 2.0.1 "What is new"')
    new = sys.argv[1]
    notes = sys.argv[2] if len(sys.argv) > 2 else f"Church Presenter {new}"
    vfile = os.path.join(ROOT, "app", "version.txt")
    with open(vfile, encoding="utf-8") as f:
        old = f.read().strip()
    as_tuple = lambda v: tuple(int(x) for x in v.split("."))
    if as_tuple(new) <= as_tuple(old):
        sys.exit(f"The new version ({new}) must be higher than the current one ({old}).")
    if run("git", "tag", "--list", f"v{new}", capture=True):
        sys.exit(f"Version {new} was already published.")

    print(f"\n1/4  Version {old}  ->  {new}")
    with open(vfile, "w", encoding="utf-8") as f:
        f.write(new + "\n")

    print("\n2/4  Building the Setup...")
    import build
    build.main()
    setup = os.path.join(build.OUT, f"Church Presenter Setup {new}.exe")

    print("\n3/4  Saving in Git and sending to GitHub...")
    run("git", "add", "-A", "--", ".", ":(exclude)songs")
    run("git", "add", "-u", "--", "songs")      # songs you added yourself stay private; "git add" one to publish it
    run("git", "commit", "-m", f"Version {new}\n\n{notes}")
    run("git", "tag", "-a", f"v{new}", "-m", f"Version {new}")
    run("git", "push", "origin", "HEAD", "--follow-tags")

    print("\n4/4  Publishing the GitHub Release...")
    run("gh", "release", "create", f"v{new}", setup, "--title", f"Church Presenter {new}", "--notes", notes)
    print(f"\nDone. Church Presenter {new} is published. Installed copies will offer the update.")


if __name__ == "__main__":
    main()
