package uz.phoneadmin.app

import android.app.*
import android.content.Intent
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import java.io.File

class RecordingService : Service() {
    private var rec: MediaRecorder? = null
    var filePath: String = ""

    override fun onStartCommand(i: Intent?, f: Int, s: Int): Int {
        val file = File(filesDir, "rec_${System.currentTimeMillis()}.m4a")
        filePath = file.absolutePath
        rec = MediaRecorder().apply {
            setAudioSource(MediaRecorder.AudioSource.MIC)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            setOutputFile(file.absolutePath)
            prepare(); start()
        }
        startForeground(1, notif())
        return START_STICKY
    }

    private fun notif(): Notification {
        val ch = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val c = NotificationChannel("r", "Yozish", NotificationManager.IMPORTANCE_LOW)
            (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(c)
            "r"
        } else ""
        val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            Notification.Builder(this, ch) else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setContentTitle("Audio yozilmoqda").setSmallIcon(android.R.drawable.ic_btn_speak_now).build()
    }

    override fun onDestroy() {
        try { rec?.stop() } catch (_: Exception) {}
        rec?.release(); rec = null
        super.onDestroy()
    }
    override fun onBind(i: Intent?): IBinder? = null
}
