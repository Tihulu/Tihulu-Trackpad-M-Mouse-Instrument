import Foundation

/// Source-labelled reference pitches, not a complete modal practice or
/// an authorization to send MIDI. Finite fragments never repeat implicitly.
public struct WorldTuningPreset: Equatable, Sendable, Identifiable {
    public enum Kind:String,Sendable {case theoretical,approximation,researchPrototype,documentedSample,mathematical}
    public enum Region:String,CaseIterable,Sendable {
        case turkish="Turkish / Anatolian",persian="Iranian / Persian",levant="Levant / Arabic"
        case greek="Greek / Bouzouki",azerbaijan="Azerbaijan",georgia="Georgia"
        case byzantine="Eastern Rome",europe="Historical European",asia="Asia",africa="Africa",americas="Americas",experimental="Mathematical / experimental"
    }
    public let id:String
    public let name:String
    public let region:Region
    public let kind:Kind
    /// Includes zero. Excludes repeated octave endpoint for periodic
    /// models, includes every documented point for finite samples.
    public let cents:[Double]
    public let octavePeriodic:Bool
    public let source:String
    public let note:String
    /// Present only when the stored pitches use an equal division of the octave.
    /// A cultural region is not a tuning system: AEU ratio references are not 53-EDO.
    public let equalDivisions:Int?

    public func tuning(rootMIDI:Int=60,referenceA4:Double=440)->MicrotonalKeyboardTuning? {
        guard octavePeriodic else{return nil}
        return .init(degrees:cents,rootMIDI:rootMIDI,referenceA4:referenceA4)
    }
}

public enum WorldTuningLibrary {
    private typealias P=WorldTuningPreset
    private static let panteli="Maria Panteli (2011), Table 2.3 p.26 / Table 2.2 p.23, https://mpanteli.github.io/pubs/thesis_2011.pdf"
    private static let abdoli="Sajjad Abdoli (2011), ISMIR, Table 1 p.276, https://ismir2011.ismir.net/papers/PS2-18.pdf"
    private static let maqam="https://www.maqamworld.com/en/maqam.php ; https://www.yedidmusic.com/maqamat"
    private static let archive="https://www.huygens-fokker.org/microtonality/scales.html"
    private static let damusc="McBride, Passmore, Tlusty (2023), DaMuSc, https://doi.org/10.1371/journal.pone.0284851 ; https://github.com/jomimc/DaMuSc/blob/master/Data/measured_scales.csv ; "
    private static let nihavend="\u{130}smail Hakk\u{131} \u{D6}zkan, Nihâvend, TDV (2007), https://islamansiklopedisi.org.tr/nihavend--musiki"
    private static let aeu="Ozan Yarman (2007), Tables 6 and 10–11, https://www.ozanyarman.com/files/Abjad-JIMS-071119.pdf"
    private static let song="SymbTr, Kimseye Etmem \u{15E}ikâyet, Koma53/NotaAE columns, https://github.com/MTG/SymbTr/blob/master/txt/nihavent--sarki--kapali_curcuna--kimseye_etmem--kemani_sarkis_efendi.txt"
    private static let bouzouki="George Grifsas (2016), Athens to Adelaide 1950–2015, Table 1 p.10, https://digital.library.adelaide.edu.au/server/api/core/bitstreams/2e7916b5-e538-495d-82ae-a9a7cd74215a/content"
    private static let bayatiShiraz="Uzeyir Hajibeyov, Principles of Azerbaijani Folk Music, example 161, https://musbook.musigi-dunya.az/en/line_sm_sekst.html"
    private static let georgianScores="Frank Scherbaum, Georgian song collection (2024), https://www.uni-potsdam.de/en/soundscapelab/computational-ethnomusicology/from-western-scores-to-harmonygrams"
    private static let grid53="53-EDO reference for the notated comma sequence, not exact AEU ratios or measured performance intonation."
    private static func make(_ id:String,_ name:String,_ region:P.Region,_ kind:P.Kind,_ cents:[Double],_ source:String,_ note:String,periodic:Bool=true,divisions:Int?=nil)->P {
        .init(id:id,name:name,region:region,kind:kind,cents:cents,octavePeriodic:periodic,source:source,note:note,equalDivisions:divisions)
    }
    private static func steps(_ steps:[Int],divisions:Int)->[Double] {
        var sum=0
        return steps.map{step in
            let c=1200*Double(sum)/Double(divisions)
            sum+=step
            return c
        }
    }
    private static func tr(_ id:String,_ name:String,_ intervals:[Int],_ note:String="Fixed theoretical pitch collection; seyir and intonation vary.")->P {
        make("tr."+id,name,.turkish,.theoretical,steps(intervals,divisions:53),panteli,grid53+" "+note,divisions:53)
    }
    private static func ir(_ id:String,_ name:String,_ cents:[Double])->P {
        make("ir."+id,name,.persian,.researchPrototype,cents,abdoli,"Published classification prototype, not a definitive radif tuning or fixed performance intonation.")
    }
    private static func ar(_ id:String,_ name:String,_ cents:[Double],_ note:String="Idealized 24-EDO pitch collection; local ajnas and performance intonation vary.")->P {
        make("ar."+id,name,.levant,.approximation,cents,maqam,note,divisions:24)
    }
    private static func byz(_ id:String,_ name:String,_ intervals:[Int])->P {
        make("byz."+id,name,.byzantine,.theoretical,steps(intervals,divisions:72),panteli,"72-EDO reference interval model; chant genre, attraction and melodic course matter.",divisions:72)
    }
    private static func gr(_ id:String,_ name:String,_ semitones:[Int])->P {
        make("gr."+id,name+" · bouzouki",.greek,.theoretical,semitones.map{Double($0)*100},bouzouki,
             "Fixed-fret 12-TET bouzouki reference, transcribed from this source's named dromos. Naming and melodic practice vary; it does not prescribe the microtonal intonation of voices, violin or clarinet.",divisions:12)
    }
    private static func ratio(_ n:Double,_ d:Double)->Double {1200*log2(n/d)}
    private static func fifthChain(_ fifth:Double)->[Double] {
        (-5...6).map{n in
            let raw=Double(n)*fifth
            return raw-floor(raw/1200)*1200
        }.sorted()
    }

    public static let presets:[WorldTuningPreset] = [
        tr("rast","Rast · 53-comma",[9,8,5,9,9,8,5]),
        tr("ussak","U\u{15F}\u{15F}ak · 53-comma",[8,5,9,9,4,9,9],"Theoretical second degree; lower in some melodic contexts. See https://islamansiklopedisi.org.tr/ussak"),
        make("tr.ussak-lower1","U\u{15F}\u{15F}ak · second degree −1 comma",.turkish,.approximation,steps([7,6,9,9,4,9,9],divisions:53),"https://islamansiklopedisi.org.tr/ussak ; "+panteli,"Illustrative 53-EDO descending-context adjustment; not a fixed alternative for every phrase.",divisions:53),
        make("tr.ussak-lower2","U\u{15F}\u{15F}ak · second degree −2 commas",.turkish,.approximation,steps([6,7,9,9,4,9,9],divisions:53),"https://islamansiklopedisi.org.tr/ussak ; "+panteli,"Illustrative 53-EDO descending-context adjustment; other pitches held fixed for comparison only.",divisions:53),
        tr("huseyni","H\u{FC}seynî · 53-comma",[8,5,9,9,8,5,9]),
        tr("buselik","Bûselik · 53-comma",[9,4,9,9,4,9,9]),
        tr("nihavend","Nihâvend · upper K\u{FC}rdî · 53-EDO",[9,4,9,9,4,9,9],"Upper K\u{FC}rdî form. The makam also uses an upper Hicaz form and a lowered-octave leading tone; this seven-degree reference is not its complete melodic vocabulary."),
        make("tr.nihavend-yeden53","Nihâvend · K\u{FC}rdî + yeden · 53-EDO",.turkish,.theoretical,
             [0,9,13,22,31,35,44,48].map{1200*Double($0)/53},nihavend+" ; "+aeu,
             grid53+" Adds the octave equivalent of Irak: F with a four-comma sharp at a G tonic. F and F-sharp are contextual alternatives, not an eight-note ascending makam rule.",divisions:53),
        make("tr.nihavend-hicaz53","Nihâvend · upper Hicaz · 53-EDO",.turkish,.theoretical,
             [0,9,13,22,31,36,48].map{1200*Double($0)/53},nihavend+" ; "+aeu,
             grid53+" Upper Hicaz changes both the sixth and seventh degrees; it is not the upper K\u{FC}rdî form with only a raised seventh.",divisions:53),
        make("tr.nihavend-aeu-yeden","Nihâvend · K\u{FC}rdî + yeden · AEU ratios",.turkish,.theoretical,
             [0,ratio(9,8),ratio(32,27),ratio(4,3),ratio(3,2),ratio(128,81),ratio(16,9),ratio(4096,2187)],nihavend+" ; "+aeu,
             "Fixed Arel–Ezgi–Uzdilek ratio reference, normalized to Rast. Includes the octave equivalent of Irak. These Pythagorean ratios are distinct from 53-EDO and from a 5-limit just-minor chord; seyir and performed intonation remain contextual."),
        make("tr.nihavend-aeu-hicaz","Nihâvend · upper Hicaz · AEU ratios",.turkish,.theoretical,
             [0,ratio(9,8),ratio(32,27),ratio(4,3),ratio(3,2),ratio(6561,4096),ratio(4096,2187)],nihavend+" ; "+aeu,
             "Fixed Arel–Ezgi–Uzdilek ratio reference, normalized to Rast, with Hisar and Evi\u{E7} in the upper Hicaz. A tuning reference does not encode the makam's melodic course."),
        make("tr.nihavend-song53","Nihâvend · Kimseye Etmem \u{15E}ikâyet · score 53-EDO",.turkish,.documentedSample,
             [0,9,13,22,26,31,35,39,44,48].map{1200*Double($0)/53},song,
             "Pitch-class collection from this notated song, referenced to G/Rast; choose a G tonic for the written pitch names. Includes C-sharp and E one comma flat. The B grace note is B five commas flat. A score-derived 53-EDO reference, not a measured recording or a universal Nihâvend scale.",divisions:53),
        make("tr.nihavend-song-aeu","Nihâvend · Kimseye Etmem \u{15E}ikâyet · AEU ratios",.turkish,.theoretical,
             [0,ratio(9,8),ratio(32,27),ratio(4,3),ratio(1024,729),ratio(3,2),ratio(128,81),ratio(32768,19683),ratio(16,9),ratio(4096,2187)],song+" ; "+aeu,
             "The song's note spellings mapped to the published Arel–Ezgi–Uzdilek ratios and normalized to G/Rast. This is an explicit theoretical alternative to the score's 53-EDO grid, not a recording-derived tuning."),
        tr("hicaz-a","Hicaz · variant A",[5,12,5,9,4,9,9]),
        tr("hicaz-b","Hicaz · variant B",[5,12,5,9,8,5,9]),
        tr("hicazkar","Hicazkâr · 53-comma",[5,12,5,9,5,12,5]),
        tr("sedaraban","\u{15E}edaraban · 53-comma",[5,12,5,9,5,12,5]),
        tr("suzidil","Sûzidil · 53-comma",[5,13,4,9,5,12,5]),
        tr("suzinak","Sûzinak · 53-comma",[9,8,5,9,5,12,5]),
        tr("segah-a","Segâh · variant A",[5,9,8,9,5,9,8]),
        tr("segah-b","Segâh · variant B",[5,9,8,9,5,13,4]),
        tr("kurdilihicazkar","K\u{FC}rdîlihicazkâr · 53-comma",[4,9,9,9,4,9,9]),
        make("tr.saba","Sabâ · finite reference",.turkish,.theoretical,[0,8,13,18,31,35,44,49].map{1200*Double($0)/53},panteli,"Finite 53-EDO reference to the non-octave sequence in Table 2.3; no implicit octave repetition.",periodic:false,divisions:53),
        ir("shur","Šur / Shur",[0,149,300,500,702,783,985]),
        ir("nava","Navā",[0,149,300,500,702,783,985]),
        ir("segah","Segāh",[0,198,352,495,707,826,1013]),
        ir("chahargah","Čahārgāh",[0,134,397,497,634,888,994]),
        ir("homayun","Homāyun",[0,100,398,502,715,800,990]),
        ir("mahur","Māhur",[0,208,397,497,702,891,994]),
        ir("rast-panjgah","Rāst-Panjgāh",[0,208,397,497,702,891,994]),
        ar("rast","Rast · 24-EDO model",[0,200,350,500,700,900,1050]),
        ar("bayati","Bayati · 24-EDO model",[0,150,300,500,700,800,1000]),
        ar("hijaz","Hijaz · 24-EDO model",[0,100,400,500,700,800,1000]),
        ar("kurd","Kurd · 24-EDO model",[0,100,300,500,700,800,1000]),
        ar("nahawand","Nahawand · lower Nahawand / upper Hijaz model",[0,200,300,500,700,800,1100]),
        ar("ajam","Ajam · major-like model",[0,200,400,500,700,900,1100]),
        make("ar.bayati-shuri","Bayati Shuri · 24-EDO model",.levant,.approximation,[0,150,300,500,600,900,1000],"https://www.maqamworld.com/en/maqam/bayati_shuri.php ; "+maqam,"Bayati and Hijaz on the fourth; idealized fixed pitches.",divisions:24),
        make("ar.suznak","Suznak · 24-EDO model",.levant,.approximation,[0,200,350,500,700,800,1100],"https://www.maqamworld.com/en/maqam/suznak.php ; "+maqam,"Rast and Hijaz on the fifth; idealized fixed pitches.",divisions:24),
        make("ar.nikriz","Nikriz · 24-EDO model",.levant,.approximation,[0,200,300,600,700,900,1000],"https://www.maqamworld.com/en/maqam/nikriz.php ; "+maqam,"Nikriz and Nahawand on the fifth; idealized fixed pitches.",divisions:24),
        make("ar.nahawand-kurd","Nahawand · upper Kurd",.levant,.approximation,[0,200,300,500,700,800,1000],"https://www.maqamworld.com/en/maqam/nahawand.php ; "+maqam,"Alternate upper jins in an idealized 24-EDO model.",divisions:24),
        make("ar.rast-nahawand","Rast · upper Nahawand",.levant,.approximation,[0,200,350,500,700,900,1000],"https://www.maqamworld.com/en/maqam/rast.php ; "+maqam,"Alternate upper jins in an idealized 24-EDO model.",divisions:24),
        make("ar.huzam","Huzam · 24-EDO model",.levant,.approximation,[0,150,350,450,750,850,1050],"https://www.maqamworld.com/en/maqam/huzam.php ; "+maqam,"Relative to Sikah tonic; idealized fixed pitches, actual neutral intervals vary.",divisions:24),
        make("ar.jins-sikah","Jins Sikah · fragment",.levant,.approximation,[0,150,350],"https://www.maqamworld.com/en/jins/sikah.php ; "+maqam,"Idealized 24-EDO trichord relative to its own tonic; not a full maqam.",periodic:false,divisions:24),
        make("ar.jins-saba","Jins Saba · four-note fragment",.levant,.approximation,[0,150,300,400],"https://www.maqamworld.com/en/jins/saba.php ; "+maqam,"Four-note excerpt in idealized 24-EDO. The source describes an ambiguous jins size and multiple ghammaz possibilities; this fragment is not the complete jins or an octave scale.",periodic:false,divisions:24),
        gr("armoniko-minore","Armoniko Minore",[0,2,3,5,7,8,11]),
        gr("diatoniko-minore","Diatoniko Minore",[0,2,3,5,7,8,10]),
        gr("kartziyar","Kartziyar",[0,2,3,5,6,9,10]),
        gr("kiourdi","Kiourdi",[0,2,3,5,7,9,10]),
        gr("niavent","Niavent",[0,2,3,6,7,8,11]),
        gr("ousak","Ousak",[0,1,3,5,7,8,10]),
        gr("poimeniko-minore","Poimeniko Minore",[0,2,3,6,7,9,10]),
        gr("sambah","Sambah",[0,2,3,4,7,8,10]),
        gr("hitzaz","Hitzaz",[0,1,4,5,7,8,10]),
        gr("hitzazkiar","Hitzazkiar",[0,1,4,5,7,8,11]),
        gr("houzam","Houzam",[0,3,4,5,7,9,11]),
        gr("matzore","Matzore",[0,2,4,5,7,9,11]),
        gr("peiraiotikos","Peiraiotikos",[0,1,4,6,7,8,11]),
        gr("rast-ascending","Rast ascending",[0,2,4,5,7,9,11]),
        gr("rast-descending","Rast descending",[0,2,4,5,7,9,10]),
        gr("segiah","Segiah",[0,3,4,5,7,8,11]),
        gr("tabahaniotikos","Tabahaniotikos",[0,2,4,5,7,8,11]),
        make("az.bayati-shiraz","Bayati-Shiraz · Hajibeyov pitch classes",.azerbaijan,.theoretical,
             [0,2,3,5,7,8,9,11].map{Double($0)*100},bayatiShiraz,
             "12-TET pitch-class comparison of example 161, normalized to its C tonic. The source's lower G-A-B-C and upper D-E-flat-F-G-A-flat include register-dependent sixths and a lower leading tone. Octave-folding is for keyboard comparison, not an eight-note ascending mugham rule or measured performance tuning.",divisions:12),
        make("az.ayriliq-symbtr53","Ayriliq · Turkish score reference · 53-EDO",.azerbaijan,.documentedSample,
             [0,9,13,17,22,31,35,44,48].map{1200*Double($0)/53},
             "SymbTr, Fikrimden Geceler Yatabilmirem, Koma53/NotaAE columns, https://github.com/MTG/SymbTr/blob/246bbe362ef17cf9d200b5296e06473f29768be3/txt/buselik--turku--semai--fikrimden_geceler--.txt ; https://konservatoriya.az/?p=1592",
             "A-specific pitch-class collection from the Turkish Buselik-labelled transcription of Ali Salimi's Ayriliq. Azerbaijani scholarship identifies the song with Bayati-Shiraz. Includes contextual C-sharp and both G and G-sharp. This 53-EDO notation model is not a universal Bayati-Shiraz tuning.",divisions:53),
        make("ge.score-diatonic","Georgian · Western score comparison",.georgia,.approximation,
             [0,2,4,5,7,9,11].map{Double($0)*100},georgianScores,
             "Diatonic 12-TET reference for the cited Western score comparisons, normalized to C. Georgian vocal tuning and harmonic adjustments are not captured by this grid. Use the original performances and the source's alternative harmonygrams for intonation study.",divisions:12),
        byz("first","First echos",[10,8,12,12,10,8,12]),
        byz("first-plagal","First plagal echos",[10,8,12,12,10,8,12]),
        byz("second","Second echos",[8,14,8,12,8,14,8]),
        byz("second-plagal","Second plagal echos",[6,20,4,12,6,20,4]),
        byz("third","Third echos",[12,12,6,12,12,12,6]),
        byz("grave","Grave echos · Papadika",[8,12,10,12,8,16,6]),
        byz("fourth","Fourth echos · Eirmologika",[8,12,12,10,8,12,10]),
        byz("fourth-plagal","Fourth plagal echos",[12,10,8,12,12,10,8]),
        make("eu.pythagorean","Pythagorean · fifth chain",.europe,.mathematical,fifthChain(ratio(3,2)),archive,"Twelve pitches from fifths -5 through +6; one chosen spelling."),
        make("eu.meantone-quarter","Quarter-comma meantone",.europe,.mathematical,fifthChain(ratio(3,2)-ratio(81,80)/4),archive,"Twelve pitches, fifth narrowed by one quarter syntonic comma; spelling matters."),
        make("eu.meantone-third","Third-comma meantone",.europe,.mathematical,fifthChain(ratio(3,2)-ratio(81,80)/3),archive,"Twelve pitches, fifth narrowed by one third syntonic comma; spelling matters."),
        make("eu.ji-major","5-limit just major",.europe,.mathematical,[0,ratio(9,8),ratio(5,4),ratio(4,3),ratio(3,2),ratio(5,3),ratio(15,8)],archive,"One explicit ratio choice; not all historical just scales."),
        make("asia.thai-7","Thai seven-equal model",.asia,.approximation,(0..<7).map{1200*Double($0)/7},"https://journals.sagepub.com/doi/10.1177/2059204318802505","Idealized equal-step model, not a measurement of all Thai ensembles.",divisions:7),
        make("asia.slendro-m0001","Sléndro 1 · documented reference",.asia,.documentedSample,[0,263,486,739,975],damusc+"M0001 https://scalelibrary.org/scales/damusc/Indonesia_Slendro_01_a/","Secondary-source instrument reference; the original instrument is unspecified. Not a recording-derived or universal gamelan tuning."),
        make("asia.pelog-m0002","Pélog 1 · documented reference",.asia,.documentedSample,[0,167,412,537,683,935,1100],damusc+"M0002 https://scalelibrary.org/scales/damusc/Indonesia_Pelog_01_a/","Secondary-source instrument reference; the original instrument is unspecified. Not a recording-derived or universal gamelan tuning."),
        make("asia.koto-m0420","Japan · koto master (Ellis, 1885)",.asia,.documentedSample,[0,683,868,1020,1366,1473,1883],damusc+"M0420 https://scalelibrary.org/scales/damusc/Japan_Koto_master/","Finite historic measurement; no octave or tonic inferred.",periodic:false),
        make("asia.korea-m0240","Korea · Sangyongsan 1 (voice)",.asia,.documentedSample,[0,141,458,705,881,1208],damusc+"M0240 https://doi.org/10.2307/40285789","Finite documented pitch distribution; do not force 1200-cent normalization.",periodic:false),
        make("americas.peru-m0153","Peru · K’ero 2 (voice)",.americas,.documentedSample,[0,235,465,525,765,930,1215],damusc+"M0153 https://scalelibrary.org/scales/damusc/Peru_Kero_02/","Finite documented collection, no repeat period inferred.",periodic:false),
        make("africa.likembe-m0196","Angola · Chisende 10618",.africa,.documentedSample,[0,149,361,538,674,851],damusc+"M0196 https://doi.org/10.21504/amj.v6i1.1097","Instrument-specific measurement; first pitch used as reference, not asserted tonic."),
        make("americas.bolivia-m0045","Bolivia · Panpipe 1",.americas,.documentedSample,[0,326,742,1046,1382,1739,2108,2394],damusc+"M0045 https://scalelibrary.org/scales/damusc/Bolivia_Panpipe_01/","Finite measured range; 2394 cents is not assumed to be an octave or repeat period.",periodic:false),
        make("americas.brazil-m0154","Brazil · Pífano",.americas,.documentedSample,[0,180,350,590,810,1000,1120,1300],damusc+"M0154 https://scalelibrary.org/scales/damusc/Brazil_Pifano/","Finite documented range; 1300 cents is not assumed to be a repeat period.",periodic:false)
    ] + [5,7,12,17,19,22,24,31,36,41,53,60,72,96,128].map { (count: Int) -> P in
        let cents = (0..<count).map { 1200 * Double($0) / Double(count) }
        return make("edo." + String(count), "\(count)-EDO", .experimental, .mathematical,
                    cents, archive, "Equal octave division; not a cultural tuning claim.", divisions: count)
    } + [
        // Append to preserve preset indices stored by DAW sessions.
        make("tr.furkans-ney", "Furkan's Ney", .turkish, .theoretical,
             [0,9,13,17,22,26,31,44].map { 1200 * Double($0) / 53 }, "TIHULU custom ney preset",
             "Eight K\u{131}z ney fingering pitches in 53-EDO. Choose A4 (MIDI 69) for the original register. The pitches repeat at the octave.", divisions: 53)
    ]

    public static func preset(id:String)->WorldTuningPreset? {presets.first{$0.id==id}}
}
