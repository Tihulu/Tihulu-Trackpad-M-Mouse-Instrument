package com.tihulu.mobile.air

/** Main-thread monitor for the foreground Air stage. A live or retiring owner
 * needs a regular poll even when its camera stops producing frames. */
internal class AirStagePulse(
    private val post: (Runnable, Long) -> Unit,
    private val remove: (Runnable) -> Unit,
    private val poll: () -> Unit
) : Runnable {
    private var required = false
    private var queued = false

    fun update(foreground: Boolean, connected: Boolean, capturing: Boolean, retiring: Boolean) {
        required = foreground && (connected || capturing || retiring)
        if (required) {
            schedule()
        } else if (queued) {
            remove(this)
            queued = false
        }
    }

    override fun run() {
        if (!queued) return
        queued = false
        poll()
        schedule()
    }

    private fun schedule() {
        if (required && !queued) {
            queued = true
            post(this, 50)
        }
    }
}
