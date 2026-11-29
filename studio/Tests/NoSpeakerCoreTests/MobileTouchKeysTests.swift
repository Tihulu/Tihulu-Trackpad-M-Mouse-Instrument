import Testing
@testable import NoSpeakerCore

@Test func touchKeysMapsOnlySparseAssignedKeysAndEdges() throws {
    let piano=try #require(MobileTouchKeys(authorized:(1<<2)|(1<<10)|(1<<24)))
    #expect(piano.keys == [2,10,24])
    #expect(piano.output([.init(id:1,x:0)])?.keys == 1<<2)
    #expect(piano.output([.init(id:1,x:0.5)])?.keys == 1<<10)
    #expect(piano.output([.init(id:1,x:1)])?.keys == 1<<24)
}
@Test func touchKeysAggregatesContactsAndReleasesOnlyUnownedKeys() throws {
    let piano=try #require(MobileTouchKeys(authorized:5))
    #expect(piano.output([.init(id:1,x:0),.init(id:2,x:0.2),.init(id:3,x:1)])?.keys == 5)
    #expect(piano.output([.init(id:2,x:0.2),.init(id:3,x:1)])?.keys == 5)
    #expect(piano.output([.init(id:3,x:1)])?.keys == 4)
    #expect(piano.output([])?.keys == 0)
}
@Test func touchKeysRejectsInvalidContactSnapshotRatherThanClamping() throws {
    let piano=try #require(MobileTouchKeys(authorized:1))
    for x in [Double.nan,.infinity,-0.01,1.01] {
        #expect(piano.output([.init(id:0,x:x)]) == nil)
    }
    #expect(piano.output([.init(id:-1,x:0)]) == nil)
    #expect(piano.output([.init(id:1,x:0),.init(id:1,x:1)]) == nil)
    #expect(piano.output((0...10).map{.init(id:$0,x:0)}) == nil)
    #expect(piano.output((0..<10).map{.init(id:$0,x:0)})?.keys == 1)
    #expect(MobileTouchKeys(authorized:0)==nil)
    #expect(MobileTouchKeys(authorized:1<<25)==nil)
}

@Test func localChromaticTouchPreviewUsesBlackFirstGeometryAndPreservesLegacyZones() throws {
    let layout=try #require(MobileTouchKeys.chromaticPreviewLayout)
    let mapper=try #require(MobileTouchKeys(authorized:MobileTouchKeys.chromaticPreviewMask,chromaticPreview:true))
    for key in layout.keys {
        let x=key.x+key.width/2
        let y=key.isBlack ? 0.2 : 0.9
        #expect(mapper.output([.init(id:0,x:x,y:y)])?.keys == 1<<key.note)
    }
    #expect(mapper.output([.init(id:0,x:0.1)]) == nil)
    #expect(mapper.output([.init(id:0,x:0.1,y:.nan)]) == nil)
    #expect(MobileTouchKeys(authorized:5,chromaticPreview:true) == nil)
    let legacy=try #require(MobileTouchKeys(authorized:5))
    #expect(legacy.output([.init(id:0,x:0.9)])?.keys == 4)
    let black=try #require(layout.keys.first(where:{$0.isBlack}))
    let white=try #require(layout.keys.first(where:{!$0.isBlack}))
    let contacts=[MobileTouchKeys.Contact(id:0,x:black.x+black.width/2,y:0.2),.init(id:1,x:white.x+white.width/2,y:0.9)]
    #expect(mapper.output(contacts)?.keys == 3)
}
