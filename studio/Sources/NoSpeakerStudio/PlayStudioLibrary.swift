#if os(macOS)
import SwiftUI

enum PlayStudio: String, CaseIterable, Identifiable {
    case pocket = "Pocket Studio"
    case hand = "Hand Studio"
    case gamepad = "Gamepad Studio"
    case scale = "Scale Piano"
    var id: Self { self }

    var symbol: String {
        switch self {
        case .pocket: "iphone"
        case .hand: "hand.raised"
        case .gamepad: "gamecontroller"
        case .scale: "pianokeys"
        }
    }
    var subtitle: String {
        switch self {
        case .pocket: "Phone and tablet"
        case .hand: "Camera and gestures"
        case .gamepad: "Xbox and game controllers"
        case .scale: "Keys and world tunings"
        }
    }
    var color: Color {
        switch self {
        case .pocket: Color(red:0.84,green:0.76,blue:0.98)
        case .hand: Color(red:0.58,green:0.86,blue:0.73)
        case .gamepad: Color(red:0.85,green:0.97,blue:0.36)
        case .scale: Color(red:1,green:0.81,blue:0.51)
        }
    }
}

enum MacPlayControl: String, CaseIterable {
    case trackpad = "Trackpad", mouse = "Magic Mouse", bar = "Touch Bar", helper = "MIDI Helper", lid = "Lid pedal"
    var symbol: String {
        switch self {
        case .trackpad: "rectangle.and.hand.point.up.left"
        case .mouse: "computermouse"
        case .bar: "rectangle.split.3x1"
        case .helper: "slider.horizontal.3"
        case .lid: "laptopcomputer"
        }
    }
}

struct PlayStudioLibrary: View {
    let language: String
    @ObservedObject var windows: NativePlayStudioWindows
    let select: (PlayStudio) -> Void
    let openWindow: (PlayStudio) -> Void
    let hardware: (MacPlayControl) -> Void
    let routes: () -> Void
    let mappings: () -> Void
    let groups: () -> Void
    let depth: () -> Void
    let phone: () -> Void
    let stage: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 13) {
                HStack {
                    Text(t("Play Setup")).font(.largeTitle.weight(.bold))
                    Spacer()
                    Button(action: stage) { Label(t("Open Stage"), systemImage: "rectangle.split.2x2") }
                    Menu {
                        Button(t("Custom mappings"), action: mappings)
                        Button(t("Phone and tablet connections"), action: phone)
                        Button(t("Instrument groups"), action: groups)
                        Button(t("LiDAR setup"), action: depth)
                        Button(t("Live Routes"), action: routes)
                    } label: { Label(t("Connections & mappings"), systemImage: "slider.horizontal.3") }
                    .fixedSize().background(StudioLayoutMarker("play-library-config"))
                }
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 9) {
                    ForEach(PlayStudio.allCases) { room in
                        HStack(spacing: 0) {
                            Button { select(room) } label: {
                                HStack(spacing: 10) {
                                    StudioLibraryIllustration(room:room)
                                        .frame(width:54,height:44).accessibilityHidden(true)
                                    VStack(alignment:.leading, spacing: 3) {
                                        Text(room.rawValue).font(.system(size:18,weight:.semibold)).foregroundStyle(.white)
                                        Text(t(room.subtitle)).font(.callout).foregroundStyle(.white.opacity(0.76))
                                    }
                                    Spacer(minLength: 0)
                                }
                                .padding(.leading,11).padding(.vertical,9)
                                .frame(maxWidth:.infinity,alignment:.leading)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain).accessibilityLabel(room.rawValue + ", " + t(room.subtitle))
                            let isOpen = windows.openRooms.contains(room)
                            let action = t(isOpen ? "Show instrument window" : "Open in separate window")
                            Button { openWindow(room) } label: {
                                Image(systemName:isOpen ? "macwindow" : "macwindow.badge.plus")
                                    .foregroundStyle(room.color)
                                    .frame(width:34,height:40).contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(action + " · " + room.rawValue)
                            .help(action)
                        }
                        .background(Color(red:0.09,green:0.11,blue:0.12), in: RoundedRectangle(cornerRadius:10))
                        .overlay(alignment:.leading) { Capsule().fill(room.color).frame(width:3,height:25) }
                        .background(StudioLayoutMarker("play-library-" + String(describing:room)))
                    }
                }
                Text(t("Mac controls")).font(.headline).padding(.top, 2)
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 7) { hardwareButtons }
                    LazyVGrid(columns:[GridItem(.adaptive(minimum:108))], alignment:.leading, spacing:7) { hardwareButtons }
                }
            }.padding(17).frame(maxWidth: 980,alignment: .leading).frame(maxWidth: .infinity,alignment:.topLeading)
        }
    }

    @ViewBuilder private var hardwareButtons: some View {
        ForEach(MacPlayControl.allCases, id: \.self) { entry in
            Button { hardware(entry) } label: {
                Label(t(entry.rawValue), systemImage:entry.symbol).fixedSize()
            }.controlSize(.large)
            .background(StudioLayoutMarker("play-library-mac-" + String(describing: entry)))
        }
    }
    private func t(_ key: String) -> String { macStudioText(key, language: language) }
}

private struct StudioLibraryIllustration: View {
    let room: PlayStudio
    var body: some View {
        Canvas { context,size in
            let sx = size.width / 64
            let sy = size.height / 44
            context.scaleBy(x:sx,y:sy)
            let ink = GraphicsContext.Shading.color(room.color)
            func plate(_ rect: CGRect, radius:CGFloat) -> Path {
                Path(roundedRect:rect,cornerRadius:radius)
            }
            switch room {
            case .pocket:
                context.stroke(plate(CGRect(x:15,y:2,width:34,height:40),radius:6),with:ink,lineWidth:1.5)
                for row in 0..<2 { for col in 0..<3 {
                    let key = CGRect(x:19+col*9,y:13+row*10,width:7,height:8)
                    context.fill(plate(key,radius:2),with:.color(room.color.opacity(row == col ? 1 : 0.45)))
                }}
                context.fill(plate(CGRect(x:25,y:6,width:13,height:2),radius:1),with:ink)
            case .scale:
                for key in 0..<7 {
                    context.fill(plate(CGRect(x:4+key*8,y:8,width:7,height:29),radius:1.4),with:ink)
                }
                for key in [0,1,3,4,5] {
                    context.fill(plate(CGRect(x:9+key*8,y:7,width:5,height:18),radius:1),with:.color(Color(white:0.12)))
                }
            case .hand:
                let icon = context.resolve(Image(systemName:"hand.raised.fill"))
                context.draw(icon, in:CGRect(x:17,y:3,width:30,height:38))
                var aim = Path()
                for (x,y,dx,dy) in [(5,7,1,1),(59,7,-1,1),(5,37,1,-1),(59,37,-1,-1)] {
                    aim.move(to:CGPoint(x:x+dx*7,y:y)); aim.addLine(to:CGPoint(x:x,y:y)); aim.addLine(to:CGPoint(x:x,y:y+dy*7))
                }
                context.stroke(aim,with:ink,lineWidth:1.5)
            case .gamepad:
                var shell=Path()
                shell.move(to:CGPoint(x:15,y:11)); shell.addQuadCurve(to:CGPoint(x:49,y:11),control:CGPoint(x:32,y:16))
                shell.addQuadCurve(to:CGPoint(x:59,y:34),control:CGPoint(x:55,y:9))
                shell.addQuadCurve(to:CGPoint(x:45,y:29),control:CGPoint(x:60,y:44))
                shell.addLine(to:CGPoint(x:20,y:29));shell.addQuadCurve(to:CGPoint(x:5,y:34),control:CGPoint(x:4,y:43))
                shell.addQuadCurve(to:CGPoint(x:15,y:11),control:CGPoint(x:8,y:15));shell.closeSubpath()
                context.stroke(shell,with:ink,lineWidth:1.7)
                var dpad=Path();dpad.move(to:CGPoint(x:17,y:20));dpad.addLine(to:CGPoint(x:26,y:20))
                dpad.move(to:CGPoint(x:21.5,y:15.5));dpad.addLine(to:CGPoint(x:21.5,y:24.5));context.stroke(dpad,with:ink,lineWidth:2)
                for (x,y) in [(46,16),(42,20),(50,20),(46,24)] {
                    context.fill(Path(ellipseIn:CGRect(x:x-1,y:y-1,width:3,height:3)),with:ink)
                }
            }
        }.foregroundStyle(room.color)
    }
}

struct StudioRoomHeading: View {
    let room: PlayStudio
    let language: String
    let goBack: () -> Void
    @Environment(\.nativeStudioShowsHeading) private var showsHeading

    var body: some View {
        if showsHeading { heading }
    }

    private var heading: some View {
        VStack(alignment:.leading,spacing:9) {
            Button(action:goBack) { Label(macStudioText("All instruments",language:language),systemImage:"chevron.left") }
                .buttonStyle(.link)
            HStack(spacing:10) {
                Image(systemName:room.symbol).foregroundStyle(room.color)
                    .frame(width:42,height:42).background(Color(white:0.12),in:RoundedRectangle(cornerRadius:9)).font(.title2)
                Text(room.rawValue).font(.largeTitle.weight(.bold))
            }
        }
    }
}
#endif
