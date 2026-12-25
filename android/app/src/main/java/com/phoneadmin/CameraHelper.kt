package uz.phoneadmin.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

class CameraHelper(private val ctx: Context, private val owner: LifecycleOwner) {
    private val exec: ExecutorService = Executors.newSingleThreadExecutor()

    fun capture(front: Boolean, cb: (String?) -> Unit) {
        val providerFuture = ProcessCameraProvider.getInstance(ctx)
        providerFuture.addListener({
            try {
                val provider = providerFuture.get()
                val sel = if (front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
                val file = File(ctx.cacheDir, "cap_${System.currentTimeMillis()}.jpg")
                val out = ImageCapture.OutputFileOptions.Builder(file).build()
                val cap = ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build()
                provider.unbindAll()
                provider.bindToLifecycle(owner, sel, cap)
                cap.takePicture(out, exec, object : ImageCapture.OnImageSavedCallback {
                    override fun onImageSaved(o: ImageCapture.OutputFileResults) {
                        val bmp = BitmapFactory.decodeFile(file.absolutePath)
                        val bo = ByteArrayOutputStream()
                        bmp.compress(Bitmap.CompressFormat.JPEG, 80, bo)
                        cb(Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP))
                        file.delete()
                    }
                    override fun onError(e: ImageCaptureException) { cb(null) }
                })
            } catch (e: Exception) { cb(null) }
        }, ContextCompat.getMainExecutor(ctx))
    }
}
