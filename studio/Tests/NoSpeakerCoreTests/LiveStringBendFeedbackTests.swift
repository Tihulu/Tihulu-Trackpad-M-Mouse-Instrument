import Testing
@testable import NoSpeakerCore

@Test func liveBendFeedbackTracksBothDirectionsAndReducedMotion() throws {
    for rows in 3...8 {
        for row in 0..<rows {
            let up = try #require(LiveStringBendFeedback(row: row, rows: rows, x: 0.6, bend: 1, reduceMotion: false))
            let down = try #require(LiveStringBendFeedback(row: row, rows: rows, x: 0.6, bend: -1, reduceMotion: false))
            let still = try #require(LiveStringBendFeedback(row: row, rows: rows, x: 0.6, bend: 1, reduceMotion: true))
            #expect(up.tipY < up.centerY)
            #expect(down.tipY > down.centerY)
            #expect(still.tipY == still.centerY)
            #expect(up.x == 0.6)
        }
    }
}

@Test func liveBendFeedbackClipsOuterStringsAndRejectsInvalidData() throws {
    let top = try #require(LiveStringBendFeedback(row: 0, rows: 6, x: -0.5, bend: 20, reduceMotion: false))
    let bottom = try #require(LiveStringBendFeedback(row: 5, rows: 6, x: 1.5, bend: -20, reduceMotion: false))
    #expect(top.x == 0)
    #expect(top.tipY == 0)
    #expect(bottom.x == 1)
    #expect(bottom.tipY == 1)
    #expect(LiveStringBendFeedback(row: 6, rows: 6, x: 0.5, bend: 1, reduceMotion: false) == nil)
    #expect(LiveStringBendFeedback(row: 0, rows: 0, x: 0.5, bend: 1, reduceMotion: false) == nil)
    #expect(LiveStringBendFeedback(row: 0, rows: 6, x: .nan, bend: 1, reduceMotion: false) == nil)
    #expect(LiveStringBendFeedback(row: 0, rows: 6, x: 0.5, bend: .infinity, reduceMotion: false) == nil)
}
