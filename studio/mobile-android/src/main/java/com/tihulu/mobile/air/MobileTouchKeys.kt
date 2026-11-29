package com.tihulu.mobile.air

/** Pure bounded snapshot mapping for a future native touch piano.
 * Caller supplies the complete currently owned touches of the active view
 * generation. No historical events, synthetic timestamps or MIDI destinations.
 * Invalid means retire transport; empty is explicit release. */
internal class MobileTouchKeys(authorized:Int,private val chromaticPreview:Boolean=false) {
    companion object {
        const val MAX_CONTACTS=10
        const val CHROMATIC_PREVIEW_MASK=(1 shl 13)-1
        data class PianoKey(val note:Int,val x:Double,val width:Double,val height:Double,val black:Boolean)
        // C through next C: eight white keys, five black keys, black drawn last.
        val chromaticLayout:List<PianoKey> =
            listOf(0,2,4,5,7,9,11,12).mapIndexed { i,n -> PianoKey(n,i/8.0,1/8.0,1.0,false) } +
            listOf(1 to 1,3 to 2,6 to 4,8 to 5,10 to 6).map { (n,b) -> PianoKey(n,(b-0.32)/8.0,0.64/8.0,0.63,true) }
    }
    data class Contact(val id:Int,val x:Double,val y:Double?=null)
    init {require(authorized in 1 until (1 shl 25));require(!chromaticPreview||authorized==CHROMATIC_PREVIEW_MASK)}
    val keys:List<Int> = (0..24).filter{authorized and (1 shl it)!=0}
    fun output(contacts:List<Contact>):AirOutput? {
        if(contacts.size>MAX_CONTACTS)return null
        val seen=mutableSetOf<Int>()
        var mask=0
        for(c in contacts){
            if(c.id<0||!seen.add(c.id)||!c.x.isFinite()||c.x !in 0.0..1.0)return null
            if(chromaticPreview){
                val y=c.y?:return null
                if(!y.isFinite()||y !in 0.0..1.0)return null
                val key=chromaticLayout.asReversed().firstOrNull {
                    c.x>=it.x&&(c.x<it.x+it.width||(c.x==1.0&&it.x+it.width>=1.0-1e-12))&&y<=it.height
                }
                if(key!=null)mask=mask or (1 shl key.note)
            }else{
                val column=minOf(keys.lastIndex,(c.x*keys.size).toInt())
                mask=mask or (1 shl keys[column])
            }
        }
        return AirOutput(keys=mask)
    }
}
