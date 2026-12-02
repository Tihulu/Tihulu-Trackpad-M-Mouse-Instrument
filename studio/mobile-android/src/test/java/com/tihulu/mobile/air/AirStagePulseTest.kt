package com.tihulu.mobile.air

import org.junit.Assert.*
import org.junit.Test

class AirStagePulseTest {
    private class Clock {
        var next: Runnable? = null
        var count = 0
        fun post(action: Runnable, delay: Long) {
            assertNull(next)
            assertEquals(50L, delay)
            next = action
        }
        fun remove(action: Runnable) {
            assertSame(next, action)
            next = null
        }
        fun tick() {
            val action = next ?: return
            next = null
            count++
            action.run()
        }
    }

    @Test fun idleAndBackgroundScheduleNothingWhileEveryLiveOwnerKeepsItsCadence() {
        val clock = Clock()
        var polls = 0
        val pulse = AirStagePulse(clock::post, clock::remove) { polls++ }
        pulse.update(true, false, false, false)
        repeat(1_200) { clock.tick() }
        assertEquals(0, polls)
        for (owner in 0..2) {
            pulse.update(true, owner == 0, owner == 1, owner == 2)
            repeat(20) {
                pulse.update(true, owner == 0, owner == 1, owner == 2)
                clock.tick()
            }
            val pending = clock.next!!
            pulse.update(false, true, true, true)
            assertNull(clock.next)
            pending.run()
        }
        assertEquals(60, polls)
        assertEquals(polls, clock.count)
    }

    @Test fun retirementInsideAPollQueuesOnlyUntilCleanupFinishesAndAllowsRearm() {
        val clock = Clock()
        var polls = 0
        lateinit var pulse: AirStagePulse
        pulse = AirStagePulse(clock::post, clock::remove) {
            polls++
            pulse.update(true, false, false, polls == 1)
        }
        pulse.update(true, true, true, false)
        clock.tick()
        assertNotNull(clock.next)
        clock.tick()
        assertNull(clock.next)
        pulse.update(true, true, false, false)
        clock.tick()
        assertNull(clock.next)
        assertEquals(3, polls)
    }

    @Test fun pairedSessionKeepsPollingAcrossSensorPauseAndRetirement() {
        val clock = Clock()
        var polls = 0
        val pulse = AirStagePulse(clock::post, clock::remove) { polls++ }
        pulse.update(true, true, true, false)
        clock.tick()
        pulse.update(true, true, false, true)
        clock.tick()
        pulse.update(true, true, false, false)
        clock.tick()
        pulse.update(true, false, false, false)
        assertNull(clock.next)
        assertEquals(3, polls)
    }
}
