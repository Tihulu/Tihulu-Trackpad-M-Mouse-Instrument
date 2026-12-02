package com.tihulu.mobile.air

import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.junit.Assert.*
import org.junit.Test

class MeasuredDepthXYZTest {
    private fun plane(raw:(Int,Int)->Int):DepthPlane {
        val bytes=ByteBuffer.allocate(40*32*2).order(ByteOrder.LITTLE_ENDIAN)
        for(y in 0 until 32)for(x in 0 until 40)bytes.putShort(raw(x,y).toShort())
        bytes.flip()
        return DepthPlane(bytes,40,32,80,2,2)
    }
    // Host JVM diagnostic only. The Android runtime has a different allocator.
    @Test fun profileSteadyDepthExtractionOnHostJvm() {
        val surface = plane { x, y -> if (x in 8..14 && y in 3..9) 480 else 0 }
        val volume = XYZVolume()
        val reused = MeasuredDepthReader()
        val bean = Class.forName("java.lang.management.ManagementFactory")
            .getMethod("getThreadMXBean").invoke(null)
        val api = Class.forName("com.sun.management.ThreadMXBean")
        org.junit.Assume.assumeTrue(api.isInstance(bean) &&
            api.getMethod("isThreadAllocatedMemoryEnabled").invoke(bean) == true)
        val bytes = api.getMethod("getThreadAllocatedBytes", Long::class.javaPrimitiveType)
        fun allocated() = bytes.invoke(bean, Thread.currentThread().id) as Long
        val frames = 256
        fun batch(reuse: Boolean): Long {
            val before = allocated()
            repeat(frames) {
                val reader = if (reuse) reused else MeasuredDepthReader()
                check(reader.read(surface, volume, 0)?.metres == .48)
            }
            return allocated() - before
        }
        // Warm both paths; alternate measured order to limit ordering bias.
        batch(false)
        batch(true)
        val firstFresh = batch(false)
        val firstReused = batch(true)
        val secondReused = batch(true)
        val secondFresh = batch(false)
        println("DEPTH_ALLOCATION frames=" + (2 * frames) + " freshBytes=" +
            (firstFresh + secondFresh) + " reusedBytes=" + (firstReused + secondReused))
    }

    @Test fun consecutiveDepthReadsMatchFreshReadersAfterRejectionAndResize() {
        val reader = MeasuredDepthReader()
        val target = plane { x, y -> if (x in 8..14 && y in 3..9) 480 else 0 }
        val empty = plane { _, _ -> 0 }
        val ambiguous = plane { x, y -> if ((x in 4..10 || x in 26..33) && y in 8..15) 500 else 0 }
        val truncated = DepthPlane(ByteBuffer.allocate(800), 40, 32, 80, 2, 2)
        val smaller = DepthPlane(ByteBuffer.allocate(16*16*2), 16, 16, 32, 2, 2)
        val sequence = listOf(target, empty, target, ambiguous, target, truncated, target, smaller)
        for (rotation in listOf(0, 90, 180, 270)) {
            for (surface in sequence) {
                val expected = MeasuredDepthXYZ.read(surface, XYZVolume(), rotation)
                assertEquals(expected, reader.read(surface, XYZVolume(), rotation))
                assertEquals(surface === target, expected != null)
            }
        }
    }

    @Test fun finiteTargetUsesItsOwnDepthAndRotatesInScreenSpace() {
        val surface=plane {x,y->if(x in 8..14 && y in 3..9)480 else 0}
        val p=checkNotNull(MeasuredDepthXYZ.read(surface,XYZVolume(),0))
        val rotated=checkNotNull(MeasuredDepthXYZ.read(surface,XYZVolume(),90))
        assertEquals(.48,p.metres,1e-12); assertEquals(1.0,p.confidence,0.0)
        assertEquals(p.y,rotated.x,1e-12);assertEquals(1-p.x,rotated.y,1e-12)
    }
    @Test fun refusesBackgroundAmbiguousOrLowConfidenceReturns() {
        for(surface in listOf(plane {_,_->500},
            plane {x,y->if((x in 4..10 || x in 26..33) && y in 8..15)500 else 0},
            plane {x,y->if(x in 8..14 && y in 3..9)(1 shl 13) or 500 else 0})){
            assertNull(MeasuredDepthXYZ.read(surface,XYZVolume(),0))
        }
    }
    @Test fun requiresFreshReacquisitionAndClearsAllAxesOnLoss() {
        val t=MeasuredXYZTracking(XYZVolume(),5);val p=MeasuredXYZ(.4,.5,.55,1.0)
        assertEquals(AirOutput(),t.observe(p,1,1))
        assertEquals(3,t.observe(p,2,2).xyz?.size)
        assertEquals(AirOutput(),t.observe(null,3,3))
        assertEquals(AirOutput(),t.observe(p,3,4))
        assertEquals(AirOutput(),t.observe(p,5,5))
        assertNotNull(t.observe(p,6,6).xyz)
        assertEquals(AirOutput(),t.observe(p,7,7+AirSendGate.FRESH_NS))
    }
    @Test fun delayedWatchdogRejectsBufferedReacquisitionAndFencesSilence() {
        val t=MeasuredXYZTracking(XYZVolume(),7)
        val p=MeasuredXYZ(.4,.5,.55,1.0)
        val ms=1_000_000L
        assertEquals(AirOutput(),t.observe(p,0,0))
        assertNotNull(t.observe(p,10*ms,10*ms).xyz)
        assertEquals(AirOutput(),t.observe(p,140*ms,170*ms))
        assertEquals(AirOutput(),t.observe(p,150*ms,171*ms))
        assertEquals(AirOutput(),t.observe(p,180*ms,180*ms))
        assertNotNull(t.observe(p,190*ms,190*ms).xyz)
        assertFalse(t.expire(339*ms))
        assertTrue(t.expire(340*ms))
        assertFalse(t.expire(341*ms))
        assertEquals(AirOutput(),t.observe(p,339*ms,342*ms))
        assertEquals(AirOutput(),t.observe(p,350*ms,350*ms))
        assertNotNull(t.observe(p,360*ms,360*ms).xyz)
    }
    @Test fun queuedDepthWithSteadyLatencyCanReacquireAfterSilence() {
        val tracker = MeasuredXYZTracking(XYZVolume(), 7)
        val hand = MeasuredXYZ(.4, .5, .55, 1.0)
        val ms = 1_000_000L
        tracker.observe(hand, 0, 0)
        assertNotNull(tracker.observe(hand, 30*ms, 30*ms).xyz)
        assertTrue(tracker.expire(180*ms))
        for (capture in listOf(100L, 130L, 160L, 190L)) {
            assertNull(tracker.observe(hand, capture*ms, (capture+90)*ms).xyz)
        }
        val axes = checkNotNull(tracker.observe(hand, 220*ms, 310*ms).xyz)
        assertEquals(.4, axes[0]!!, 1e-12)
        assertEquals(.5, axes[1]!!, 1e-12)
        assertEquals(.5, axes[2]!!, 1e-12)
        assertFalse(tracker.expire(369*ms))
        assertTrue(tracker.expire(370*ms))
    }
    @Test fun calibrationRecordRejectsFractionalAndNonfiniteRoleValues() {
        for (value in listOf(-1.0,0.5,1.9,6.5,7.0,Double.NaN,Double.POSITIVE_INFINITY)) {
            assertNull(XYZCalibrationRecord.roleIndex(value))
        }
        for (value in listOf(0.0,1.5,7.5,8.0,Double.NaN,Double.NEGATIVE_INFINITY)) {
            assertNull(XYZCalibrationRecord.axisMask(value))
        }
        assertEquals(0,XYZCalibrationRecord.roleIndex(0.0))
        assertEquals(6,XYZCalibrationRecord.roleIndex(6.0))
        assertEquals(5,XYZCalibrationRecord.axisMask(5.0))
    }
    @Test fun decimalCalibrationStepsHonorMinimumSpacing() {
        val exact=XYZVolume(.3,.35,.7,.75,.2,.3)
        assertTrue(exact.valid)
        assertEquals(listOf(1.0,1.0,1.0),exact.axes(MeasuredXYZ(.35,.75,.3,1.0),7))
        assertFalse(exact.copy(right=.349999).valid)
        assertFalse(exact.copy(far=.299999).valid)
        assertFalse(exact.copy(left=-Math.ulp(1.0)).valid)
    }
    @Test fun pitchRolesSkipUnassignedKeysAndResetBoundaryOnLoss() {
        val keys=MeasuredXYZKeys((1 shl 2) or (1 shl 19),2)
        assertEquals(1 shl 2,keys.output(listOf(1.0,1.0,.1)).keys)
        assertEquals(1 shl 2,keys.output(listOf(1.0,1.0,.53)).keys)
        assertEquals(0,keys.output(null).keys)
        assertEquals(1 shl 19,keys.output(listOf(0.0,0.0,.53)).keys)
    }
}
