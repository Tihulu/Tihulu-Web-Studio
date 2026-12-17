# Studio dictation

Dictation records one microphone take of up to 55 seconds. Stop to transcribe. Edit or copy the text, or expand **Lyric cues** to step through the words. Text stays in the editor until the window closes. The interface and the spoken language have independent selectors. Recognition runs locally.

## macOS

Run the Mac preparation script before launching a development checkout or building an app. Xcode command line tools compile the universal Apple Speech helper. Permit microphone and speech recognition when macOS asks. Apple Speech requires on-device recognition for the chosen locale. Availability depends on macOS, the installed language assets, and the hardware. You can also place the cursor in the editor and use the Dictation shortcut configured in System Settings.

## Whisper.cpp on macOS, Windows and Linux

1. Install the upstream whisper.cpp command-line executable and its runtime libraries. Put `whisper-cli` (`whisper-cli.exe` on Windows) on PATH, or set `TIHULU_WHISPER_CLI` to its absolute path before launching the desktop application.
2. Obtain a multilingual GGML model supported by your installed whisper.cpp version, such as `ggml-base.bin`. The English-only `.en` models support English.
3. In the Dictation window choose **Whisper.cpp → Choose model…** and select the model file. Alternatively, set `TIHULU_WHISPER_MODEL` to its absolute path. Choose the spoken language and click **Record**. A Windows user can also click in the editor and use **Windows + H** with Windows voice typing configured.

The app stores the selected model path in its user data directory. Audio and recognition output use a private temporary directory that is removed after recognition finishes or fails. Closing the window during recognition cancels the worker. Upstream models and recognizer binaries for Whisper.cpp are separate installations.

[Whisper.cpp installation](https://github.com/ggml-org/whisper.cpp) · [GGML models](https://github.com/ggml-org/whisper.cpp/tree/master/models)
