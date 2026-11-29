# Church Presenter

Free church presentation software for Windows: Bible verses in one click or by typing (`John 3:16`, `16`, `sss 23`),
hymns and songs, Order of Service graphics, pictures and videos, countdown and sermon timers,
a phone remote, and output to the projector and to vMix (Web Browser input or GT title).

## Install
Download **Church Presenter Setup x.y.z.exe** from the [Releases](../../releases) page and run it.
No administrator password is needed. Updates install themselves from inside the app
(Settings › Help & About › Check for updates).

## For the maintainer
* `Start Church Presenter.bat` – run from this folder (needs Python 3 installed).
* `Make setup files.bat` – builds the Setup wizard and a portable zip into `Setup files/`
  (needs [Inno Setup 6](https://jrsoftware.org/isinfo.php) and the embeddable Python zip in `tools/cache/`).
* `Publish new version.bat` – asks for the new version number, builds the Setup, commits, tags,
  pushes and creates the GitHub Release that installed copies update from.

Credits for photos, fonts, Bibles and hymn books are in the app: Settings › Help & About › Credits & sources.
