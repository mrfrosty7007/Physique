package com.physique.gymtracker;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

@CapacitorPlugin(name = "UpdateInstaller")
public class UpdateInstallerPlugin extends Plugin {
    private long activeDownloadId = -1;
    private BroadcastReceiver downloadReceiver;
    private DownloadManager downloadManager;

    @Override
    public void load() {
        Context context = getContext();
        downloadManager = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
        downloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context receiverContext, Intent intent) {
                if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) return;
                long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (completedId != activeDownloadId) return;
                handleDownloadCompletion(completedId);
            }
        };
        ContextCompat.registerReceiver(
            context,
            downloadReceiver,
            new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
            // DownloadManager is a system service outside this app's UID.
            ContextCompat.RECEIVER_EXPORTED
        );
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String downloadUrl = call.getString("url");
        Uri uri = downloadUrl == null ? null : Uri.parse(downloadUrl);
        if (uri == null || !"https".equals(uri.getScheme()) ||
            !"github.com".equals(uri.getHost()) ||
            !uri.getPath().startsWith("/mrfrosty7007/Physique/releases/download/") ||
            !uri.getPath().endsWith("/Physique.apk")) {
            call.reject("The update URL is not a trusted Physique GitHub release.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            getActivity().startActivity(settingsIntent);
            call.reject("Allow Physique to install updates from this source, then try again.");
            return;
        }

        if (downloadManager == null) {
            call.reject("Android's download service is unavailable.");
            return;
        }

        try {
            File downloadDirectory = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (downloadDirectory == null) {
                call.reject("Could not access the app's private update folder.");
                return;
            }
            File apkFile = new File(downloadDirectory, "Physique-update.apk");
            if (apkFile.exists() && !apkFile.delete()) {
                call.reject("Could not replace the previous update download.");
                return;
            }

            DownloadManager.Request request = new DownloadManager.Request(uri);
            request.setTitle("Physique update");
            request.setDescription("Downloading the latest signed app version");
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalFilesDir(
                getContext(), Environment.DIRECTORY_DOWNLOADS, "Physique-update.apk"
            );
            activeDownloadId = downloadManager.enqueue(request);
            JSObject result = new JSObject();
            result.put("downloadId", activeDownloadId);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not start the APK download.", error);
        }
    }

    private void handleDownloadCompletion(long downloadId) {
        DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
        try (Cursor cursor = downloadManager.query(query)) {
            if (cursor == null || !cursor.moveToFirst()) {
                notifyFailure("Android could not find the completed APK download.");
                return;
            }
            int statusIndex = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
            int reasonIndex = cursor.getColumnIndex(DownloadManager.COLUMN_REASON);
            int status = cursor.getInt(statusIndex);
            if (status != DownloadManager.STATUS_SUCCESSFUL) {
                int reason = reasonIndex >= 0 ? cursor.getInt(reasonIndex) : -1;
                notifyFailure("APK download failed (Android download code " + reason + ").");
                return;
            }
        } catch (Exception error) {
            notifyFailure("Could not verify the downloaded APK.");
            return;
        }

        File apkFile = new File(
            getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS),
            "Physique-update.apk"
        );
        if (!apkFile.isFile() || apkFile.length() == 0) {
            notifyFailure("The downloaded APK is missing or empty.");
            return;
        }

        try {
            Uri apkUri = FileProvider.getUriForFile(
                getContext(), getContext().getPackageName() + ".fileprovider", apkFile
            );
            Intent installerIntent = new Intent(Intent.ACTION_VIEW);
            installerIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installerIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(installerIntent);
            JSObject event = new JSObject();
            notifyListeners("updateDownloadComplete", event);
        } catch (Exception error) {
            notifyFailure("Android could not open the package installer.");
        }
    }

    private void notifyFailure(String message) {
        JSObject event = new JSObject();
        event.put("message", message);
        notifyListeners("updateDownloadFailed", event);
    }

    @Override
    protected void handleOnDestroy() {
        if (downloadReceiver != null) {
            try {
                getContext().unregisterReceiver(downloadReceiver);
            } catch (IllegalArgumentException ignored) {
                // The receiver may already have been removed with the activity.
            }
        }
        super.handleOnDestroy();
    }
}
