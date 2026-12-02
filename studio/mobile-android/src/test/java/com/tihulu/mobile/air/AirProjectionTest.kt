package com.tihulu.mobile.air
import org.junit.Assert.*
import org.junit.Test

class AirProjectionTest {
    private fun h(open:Boolean=true,side:String="right",fingers:Int?=null)=Observation(Hand(.25,.5,if(open).6 else .1),side,1f,fingers)
    @Test fun retainedBeamRangeOnlyBlocksDepthInstruments() {
        for (mode in AirMode.entries) {
            val result = runCatching { AirProjection(mode, (1 shl 25)-1, HandRole.LEFT, near=.8, far=.4) }
            assertEquals(mode.name, mode == AirMode.BEAM_KEYS || mode == AirMode.BEAM_HELPER, result.isFailure)
        }
        val helper = AirProjection(AirMode.HORIZONTAL, 0, near=.8, far=.4)
        assertNull(helper.receive(Frame(listOf(h()), 1), 1).level)
        assertEquals(.25, helper.receive(Frame(listOf(h()), 50_000_001), 50_000_001).level!!, .0001)
        assertNull(helper.receive(Frame(emptyList(), 100_000_001), 100_000_001).level)
    }
    @Test fun releaseAndRearm() {
        val p=AirProjection(AirMode.PINCH_KEYS,17)
        var t=0L
        fun step(open:Boolean):AirOutput {t+=60_000_000;return p.receive(Frame(listOf(h(open)),t),t)}
        assertEquals(0,step(false).keys);assertEquals(0,step(false).keys)
        step(true);assertEquals(1,step(false).keys)
        t+=160_000_000
        assertEquals(AirOutput(),p.expire(t))
        assertEquals(0,step(false).keys);assertEquals(0,step(false).keys)
        assertEquals(0,step(true).keys);assertEquals(1,step(false).keys)
    }
    @Test fun rotatedHelperAndLoss() {
        val p=AirProjection(AirMode.HORIZONTAL,0,HandRole.RIGHT,Orientation.DOWN)
        assertNull(p.receive(Frame(listOf(h()),1),1).level)
        assertEquals(.75,p.receive(Frame(listOf(h()),50_000_001),50_000_001).level!!,.0001)
        assertNull(p.receive(Frame(listOf(h(side="left")),100_000_001),100_000_001).level)
    }
    @Test fun queuedHandAndBeamRequireTwoPostLossFramesWithSteadyLatency() {
        val ms = 1_000_000L
        for (mode in listOf(AirMode.HORIZONTAL, AirMode.BEAM_HELPER)) {
            val projection = AirProjection(mode, 0)
            fun sample(capture: Long, delivery: Long): Double? {
                val sensorStamp = 1500L + capture
                val frame = Frame(listOf(h()), capture*ms, sensorStamp)
                val depth = AlignedDepth(.55, DepthProvenance.CAMERA2_DEPTH16,
                    sensorStamp, sensorStamp, HandRole.SINGLE)
                return projection.receive(frame, delivery*ms, depth).level
            }
            val expected = if (mode == AirMode.HORIZONTAL) .25 else .5
            assertNull(sample(0, 0))
            assertEquals(expected, sample(30, 30)!!, 1e-12)
            assertEquals(AirOutput(), projection.expire(180*ms))
            for (capture in listOf(100L, 130L, 160L, 190L)) {
                assertNull(sample(capture, capture+90))
            }
            assertEquals(expected, sample(220, 310)!!, 1e-12)
            // A frame captured before the preceding observation expired cannot extend it.
            assertNull(sample(360, 375))
            assertNull(sample(380, 400))
            assertEquals(expected, sample(410, 430)!!, 1e-12)
        }
    }

    @Test fun beamAcceptsExactDecimalCalibrationAndRejectsShortOrInvalidRanges() {
        val beam = AirProjection(AirMode.BEAM_HELPER, 0, near=.2, far=.3)
        fun sample(stamp: Long, metres: Double): Double? {
            val depth = AlignedDepth(metres, DepthProvenance.CAMERA2_DEPTH16, stamp, stamp, HandRole.SINGLE)
            return beam.receive(Frame(listOf(h()), stamp), stamp, depth).level
        }
        assertNull(sample(1, .2))
        assertEquals(1.0, sample(2, .2)!!, 1e-12)
        assertEquals(0.0, sample(3, .3)!!, 1e-12)
        for (far in listOf(.299999, 3.000001, Double.NaN, Double.POSITIVE_INFINITY)) {
            assertTrue(runCatching { AirProjection(AirMode.BEAM_HELPER, 0, near=.2, far=far) }
                .exceptionOrNull() is IllegalArgumentException)
        }
    }
    @Test fun estimatedDepthNeverSilentlySubstitutesForHardware() {
        val p=AirProjection(AirMode.BEAM_HELPER,0)
        var t=0L
        fun step(source:DepthProvenance,offset:Long=0):AirOutput {
            t+=60_000_000
            return p.receive(Frame(listOf(h()),t),t,AlignedDepth(.55,source,t,t+offset,HandRole.SINGLE))
        }
        assertNull(step(DepthProvenance.ARCORE_ESTIMATED_OR_FUSED).level)
        assertNull(step(DepthProvenance.CAMERA2_DEPTH16).level)
        assertEquals(.5,step(DepthProvenance.CAMERA2_DEPTH16).level!!,.0001)
        assertNull(step(DepthProvenance.CAMERA2_DEPTH16,1).level)
    }
    @Test fun chordRequiresTwoHands() {
        val p=AirProjection(AirMode.CHORDS,145,HandRole.RIGHT)
        var t=0L
        fun step(count:Int,open:Boolean=true,selector:Boolean=true):AirOutput {
            t+=60_000_000
            val hands=listOf(h(open))+(if(selector)listOf(h(side="left",fingers=count))else emptyList())
            return p.receive(Frame(hands,t),t)
        }
        step(0);step(0)
        repeat(4){step(1)}
        assertEquals(145,step(1,false).keys)
        assertEquals(0,step(1,false,false).keys)
    }
}
