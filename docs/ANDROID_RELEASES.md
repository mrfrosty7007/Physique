# Android APK releases and in-app updates

Physique keeps photos, notes, and EXIF metadata in the app's local IndexedDB. The Android update checker contacts the public GitHub Releases API for version information and downloads only the signed APK asset. It never sends vault contents.

## One-time signing setup

All APK updates must use the same Android signing key. Keep the keystore and passwords in a safe backup. If the key is lost, Android will not accept future APKs as updates to the installed app.

1. Create a release keystore with Android Studio's bundled `keytool` or another trusted JDK:

   ```powershell
   keytool -genkeypair -v -keystore physique-release.jks -alias physique -keyalg RSA -keysize 4096 -validity 10000
   ```

2. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret** and add:

   - `ANDROID_KEYSTORE_BASE64`: the base64 encoding of `physique-release.jks`
   - `ANDROID_KEYSTORE_PASSWORD`: the keystore password
   - `ANDROID_KEY_ALIAS`: `physique` (or the alias selected above)
   - `ANDROID_KEY_PASSWORD`: the key password

   To copy the base64 value to the clipboard in PowerShell without printing it in the terminal:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes('.\physique-release.jks')) | Set-Clipboard
   ```

   Never commit the keystore, base64 value, or passwords.

## Publish a release

Commit and push the app changes first. Then create a semantic version tag and push it:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

The `Build and publish Android APK` workflow builds a signed `Physique.apk` and attaches it to a GitHub Release. The first APK is the installable download. Later tags such as `v1.0.1` are detected by **Settings → App Updates** in the Android app.

Android requires the user to allow Physique to install packages from this source and confirm each update in Android's package installer. Physique cannot silently install an APK. If GitHub Actions cannot sign, check that the four Actions secrets are present and that the signing key is the original one.

## Local development

Install Android Studio with an Android SDK, then run:

```powershell
npm ci
npm run android:sync
npm run android:open
```

The Android application ID is `com.physique.gymtracker`. Keep it stable so releases update the same installed app and retain its local app data.
