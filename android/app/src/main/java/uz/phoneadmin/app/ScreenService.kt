package uz.phoneadmin.app

import android.app.*
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import android.util.Base64
import java.io.ByteArrayOutputStream

class ScreenService : Service() {
    private var proj: MediaProjection? = null
    private var vd: VirtualDisplay? = null
    private var reader: ImageReader? = null

    companion object {
        var instance: ScreenService? = null
        fun isReady() = instance?.proj != null
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    override fun onStartCommand(i: Intent?, f: Int, s: Int): Int {
        val code = i?.getIntExtra("code", 0) ?: return START_NOT_STICKY
        val data: Intent? = i.getParcelableExtra("data")
        val mpm = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        proj = mpm.getMediaProjection(code, data)
        val dm = resources.displayMetrics
        reader = ImageReader.newInstance(dm.widthPixels, dm.heightPixels, PixelFormat.RGBA_8888, 2)
        vd = proj?.createVirtualDisplay("s", dm.widthPixels, dm.heightPixels, dm.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader?.surface, null, null)
        startForeground(2, notif())
        return START_STICKY
    }

    fun capture(): String? {
        val r = reader ?: return null
        val img = r.acquireLatestImage() ?: return null
        return try {
            val plane = img.planes[0]
            val buf = plane.buffer
            val bmp = Bitmap.createBitmap(plane.rowStride / plane.pixelStride,
                img.height, Bitmap.Config.ARGB_8888)
            bmp.copyPixelsFromBuffer(buf)
            val out = ByteArrayOutputStream()
            bmp.compress(Bitmap.CompressFormat.JPEG, 80, out)
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } finally { img.close() }
    }

    private fun notif(): Notification {
        val ch = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val c = NotificationChannel("s", "Screen", NotificationManager.IMPORTANCE_LOW)
            (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(c)
            "s"
        } else ""
        val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            Notification.Builder(this, ch) else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setContentTitle("Ekran tayyor").setSmallIcon(android.R.drawable.ic_menu_view).build()
    }

    override fun onDestroy() {
        vd?.release(); reader?.close(); proj?.stop(); instance = null
        super.onDestroy()
    }

    override fun onBind(i: Intent?): IBinder? = null
}
