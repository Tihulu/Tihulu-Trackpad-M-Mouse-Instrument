#if os(iOS)
import SwiftUI
import UIKit
import NoSpeakerCore

/// Local UIKit multi-touch diagnostic surface. No camera, audio or MIDI.
@MainActor struct MobileTouchPianoPreview:UIViewControllerRepresentable {
    var authorized:Int=(1<<13)-1
    var live:((MobileTouchLiveLease.Snapshot)->Bool)?=nil
    var stopped:(()->Void)?=nil
    func makeUIViewController(context:Context)->MobileTouchPianoController {
        MobileTouchPianoController(authorized:authorized,live:live,stopped:stopped)
    }
    func updateUIViewController(_ uiViewController:MobileTouchPianoController,context:Context){}
    static func dismantleUIViewController(_ uiViewController:MobileTouchPianoController,coordinator:()){
        uiViewController.retire()
    }
}

@MainActor final class MobileTouchPianoController:UIViewController {
    private let piano:MobileTouchPianoView
    private let liveMode:Bool
    private let stopped:(()->Void)?
    private let status=UILabel()
    init(authorized:Int,live:((MobileTouchLiveLease.Snapshot)->Bool)?,stopped:(()->Void)?){
        piano=MobileTouchPianoView(authorized:authorized,live:live)
        liveMode=live != nil
        self.stopped=stopped
        super.init(nibName:nil,bundle:nil)
    }
    required init?(coder:NSCoder){return nil}
    private let armButton=UIButton(type:.system)
    private let releaseButton=UIButton(type:.system)
    override func viewDidLoad(){
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let detail=UILabel()
        detail.text=liveMode ? "Assigned keys · paired Mac MIDI · up to ten contacts" : "Local piano preview · up to ten contacts · no sound or MIDI"
        detail.numberOfLines=0
        status.numberOfLines=1
        status.adjustsFontSizeToFitWidth=true
        status.minimumScaleFactor=0.6
        status.text="Stopped. Press Arm to begin."
        armButton.setTitle("Arm piano",for:.normal)
        releaseButton.setTitle(liveMode ? "Release / disconnect" : "Release all / stop",for:.normal)
        releaseButton.isEnabled=false
        armButton.addTarget(self,action:#selector(arm),for:.touchUpInside)
        releaseButton.addTarget(self,action:#selector(retire),for:.touchUpInside)
        piano.changed={ [weak self] output,armed in
            guard let self else{return}
            self.status.text = !armed ? "Stopped. Press Arm to begin." :
                self.piano.mapper?.heldKeyText(mask: output.keys)
            self.armButton.isEnabled = !armed
            self.releaseButton.isEnabled = armed
            if !armed,self.liveMode {self.stopped?()}
        }
        let stack=UIStackView(arrangedSubviews:[detail,status,piano,armButton,releaseButton])
        stack.axis = .vertical
        stack.spacing=12
        stack.translatesAutoresizingMaskIntoConstraints=false
        view.addSubview(stack)
        let guide=view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo:guide.topAnchor,constant:16),
            stack.bottomAnchor.constraint(equalTo:guide.bottomAnchor,constant:-16),
            stack.leadingAnchor.constraint(equalTo:guide.leadingAnchor,constant:16),
            stack.trailingAnchor.constraint(equalTo:guide.trailingAnchor,constant:-16),
            piano.heightAnchor.constraint(greaterThanOrEqualToConstant:100)
        ])
        status.setContentHuggingPriority(.required,for:.vertical)
        detail.setContentHuggingPriority(.required,for:.vertical)
        armButton.setContentHuggingPriority(.required,for:.vertical)
        releaseButton.setContentHuggingPriority(.required,for:.vertical)
        NotificationCenter.default.addObserver(self,selector:#selector(inactive(_:)),name:UIApplication.willResignActiveNotification,object:nil)
    }
    @objc private func inactive(_ notification:Notification){retire()}
    @objc private func arm(){if let reason=piano.arm(){status.text=reason}}
    @objc func retire(){piano.retire()}
    override func viewWillDisappear(_ animated:Bool){retire();super.viewWillDisappear(animated)}
}

@MainActor final class MobileTouchPianoView:UIView {
    private let authorized:Int
    fileprivate let mapper:MobileTouchKeys?
    private let live:((MobileTouchLiveLease.Snapshot)->Bool)?
    private var owner:MobileTouchLiveLease?
    private var armedUptime:TimeInterval=0
    private var pulseTimer:Timer?
    private var contacts:[ObjectIdentifier:(Int,UITouch)]=[:]
    private var priorSize=CGSize.zero
    var changed:((MobileAirOutput,Bool)->Void)?
    init(authorized:Int,live:((MobileTouchLiveLease.Snapshot)->Bool)?){
        self.authorized=authorized
        let localChromatic = live == nil && authorized == MobileTouchKeys.chromaticPreviewMask
        self.mapper = MobileTouchKeys(authorized: authorized, chromaticPreview: localChromatic)
        self.live=live
        super.init(frame:.zero)
        isMultipleTouchEnabled=true
        isAccessibilityElement=true
        accessibilityLabel=mapper?.layout == nil ? "\(mapper?.keys.count ?? 0) assigned logical piano zones; use multiple fingers." : "Local chromatic piano preview, thirteen keys; use multiple fingers."
        backgroundColor = .secondarySystemBackground
        contentMode = .redraw
    }
    required init?(coder:NSCoder){return nil}
    private var ownerActive:Bool {
        guard let window,window.isKeyWindow,window.windowScene?.activationState == .foregroundActive,
              UIApplication.shared.applicationState == .active,bounds.width>0,bounds.height>0 else{return false}
        let frame=convert(bounds,to:window)
        guard window.bounds.contains(frame) else{return false}
        var ancestor:UIView?=self
        while let view=ancestor {
            guard !view.isHidden,view.alpha>0 else{return false}
            if view.clipsToBounds,!view.bounds.contains(convert(bounds,to:view)){return false}
            if view===window{return true}
            ancestor=view.superview
        }
        return false
    }
    func arm()->String?{
        guard owner==nil else{return "Already armed."}
        guard ownerActive else{return "Show the whole piano in the active window, then Arm."}
        guard let lease=MobileTouchLiveLease(authorized:authorized,armedAt:MobileLANSocket.nowNS,chromaticPreview:mapper?.layout != nil) else{return "Invalid key assignment. Reconnect or reopen."}
        contacts.removeAll()
        armedUptime=ProcessInfo.processInfo.systemUptime
        owner=lease
        changed?(.init(),true);setNeedsDisplay()
        let timer=Timer(timeInterval:0.05,target:self,selector:#selector(pulse(_:)),userInfo:nil,repeats:true)
        pulseTimer=timer;RunLoop.main.add(timer,forMode:.common)
        return nil
    }
    @objc private func pulse(_ timer:Timer){
        guard timer===pulseTimer,var current=owner else{return}
        guard contacts.values.allSatisfy({$0.1.phase != .ended && $0.1.phase != .cancelled}),
              let sample=current.pulse(now:MobileLANSocket.nowNS,ownerActive:ownerActive) else{retire();return}
        owner=current
        if live?(sample)==false{retire()}
    }
    private func fresh(_ touches:Set<UITouch>)->Bool {
        let now=ProcessInfo.processInfo.systemUptime
        return !touches.isEmpty && touches.allSatisfy {
            $0.type == .direct && $0.timestamp>armedUptime && $0.timestamp<=now && now-$0.timestamp<0.15
        }
    }
    func retire(){
        guard owner != nil else{return}
        owner=nil;contacts.removeAll();pulseTimer?.invalidate();pulseTimer=nil
        changed?(.init(),false);setNeedsDisplay()
    }
    override func didMoveToWindow(){
        super.didMoveToWindow()
        if window==nil{retire()}
    }
    override func layoutSubviews(){
        super.layoutSubviews()
        let size=bounds.size
        if priorSize.width>0,priorSize.height>0,size != priorSize{retire()}
        priorSize=size
    }
    private func publish(_ change:MobileTouchOwnership.Change){
        guard var current=owner,ownerActive else{retire();return}
        var snapshot:[MobileTouchKeys.Contact]=[]
        for (id,touch) in contacts.values {
            let point=touch.location(in:self)
            guard point.y>=0,point.y<=bounds.height else{retire();return}
            snapshot.append(.init(id:id,x:Double(point.x/bounds.width),y:Double(point.y/bounds.height)))
        }
        let previousKeys = current.output.keys
        guard let sample=current.event(change,contacts:snapshot,now:MobileLANSocket.nowNS,ownerActive:ownerActive) else{retire();return}
        owner=current
        if live?(sample)==false{retire();return}
        if owner != nil, sample.output.keys != previousKeys {
            changed?(sample.output,true)
            setNeedsDisplay()
        }
    }
    override func touchesBegan(_ touches:Set<UITouch>,with event:UIEvent?){
        guard owner != nil else{return}
        guard fresh(touches),contacts.count+touches.count<=MobileTouchKeys.maximumContacts else{retire();return}
        for touch in touches {
            let identity=ObjectIdentifier(touch)
            guard touch.type == .direct,contacts[identity]==nil else{retire();return}
            let used=Set(contacts.values.map{$0.0})
            guard let id=(0..<MobileTouchKeys.maximumContacts).first(where:{!used.contains($0)}) else{retire();return}
            contacts[identity]=(id,touch)
        }
        publish(.began)
    }
    override func touchesMoved(_ touches:Set<UITouch>,with event:UIEvent?){
        guard owner != nil else{return}
        guard fresh(touches),touches.allSatisfy({contacts[ObjectIdentifier($0)] != nil}) else{retire();return}
        publish(.moved)
    }
    override func touchesEnded(_ touches:Set<UITouch>,with event:UIEvent?){
        guard owner != nil else{return}
        guard fresh(touches),touches.allSatisfy({contacts[ObjectIdentifier($0)] != nil}) else{retire();return}
        for touch in touches{contacts.removeValue(forKey:ObjectIdentifier(touch))}
        publish(.ended)
    }
    override func touchesCancelled(_ touches:Set<UITouch>,with event:UIEvent?){retire()}
    override func draw(_ rect:CGRect){
        super.draw(rect)
        guard let mapper else{return}
        let keyList = mapper.keys
        let mask=owner?.output.keys ?? 0
        if let layout=mapper.layout {
            for key in layout.keys {
                let frame=CGRect(x:CGFloat(key.x)*bounds.width,y:0,width:CGFloat(key.width)*bounds.width,height:CGFloat(key.height)*bounds.height)
                let active=mask & (1<<key.note) != 0
                let color:UIColor=active ? .systemBlue : key.isBlack ? UIColor(white:0.17,alpha:1) : UIColor(white:owner == nil ? 0.76 : 0.96,alpha:1)
                let shape=UIBezierPath(rect:frame)
                color.setFill();shape.fill();UIColor(white:0.25,alpha:1).setStroke();shape.lineWidth=1;shape.stroke()
                guard let name = mapper.displayLabel(for: key.note) else { continue }
                let label = name as NSString
                let attrs:[NSAttributedString.Key:Any]=[.font:UIFont.systemFont(ofSize:min(14,frame.width*0.48)),.foregroundColor:key.isBlack ? UIColor.white : UIColor.black]
                let size=label.size(withAttributes:attrs)
                label.draw(at:CGPoint(x:frame.midX-size.width/2,y:frame.maxY-size.height-6),withAttributes:attrs)
            }
            return
        }
        let cell=bounds.width/CGFloat(keyList.count)
        for (index,key) in keyList.enumerated() {
            let frame=CGRect(x:CGFloat(index)*cell+1,y:1,width:max(0,cell-2),height:max(0,bounds.height-2))
            let color:UIColor = mask & (1<<key) != 0 ? .systemBlue : owner==nil ? .systemGray3 : .systemGray6
            color.setFill();UIBezierPath(roundedRect:frame,cornerRadius:3).fill()
            guard let name = mapper.displayLabel(for: key) else { continue }
            let label = name as NSString
            let attrs:[NSAttributedString.Key:Any]=[.font:UIFont.systemFont(ofSize:min(14,cell*0.55)),.foregroundColor:UIColor.label]
            let size=label.size(withAttributes:attrs)
            label.draw(at:CGPoint(x:frame.midX-size.width/2,y:frame.maxY-size.height-8),withAttributes:attrs)
        }
    }
}
#endif
