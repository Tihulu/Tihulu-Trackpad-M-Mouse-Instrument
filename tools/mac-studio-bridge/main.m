// SPDX-License-Identifier: AGPL-3.0-or-later
#import "Bridge.h"
#include <math.h>
#import "NativeEditorHost.h"
#import <WebKit/WebKit.h>
#import <CoreGraphics/CoreGraphics.h>
static NSString *const StartPage=@"https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/mac-studio/";

static BOOL trusted(NSURL *url) {
    return [url.scheme isEqual:@"https"] && [url.host.lowercaseString isEqual:@"tihulu.github.io"] &&
        (!url.port || url.port.integerValue==443) && !url.user && !url.password &&
        ([url.path isEqual:@"/Tihulu-Trackpad-M-Mouse-Instrument/mac-studio/"] ||
         [url.path isEqual:@"/Tihulu-Trackpad-M-Mouse-Instrument/mac-studio"] ||
         [url.path isEqual:@"/Tihulu-Trackpad-M-Mouse-Instrument/mac-studio/index.html"]);
}

static BOOL publicStudioLink(NSURL *url) {
    // These links belong to the web interface. The privileged web view never navigates to them.
    if (![url.scheme isEqual:@"https"] || ![url.host.lowercaseString isEqual:@"tihulu.github.io"] ||
        (url.port && url.port.integerValue!=443) || url.user || url.password) return NO;
    return [@[@"/Tihulu-Trackpad-M-Mouse-Instrument", @"/Tihulu-Trackpad-M-Mouse-Instrument/",
              @"/Tihulu-Trackpad-M-Mouse-Instrument/studios", @"/Tihulu-Trackpad-M-Mouse-Instrument/studios/",
              @"/Tihulu-Trackpad-M-Mouse-Instrument/mac-studio/guide.html",
              @"/Tihulu-Trackpad-M-Mouse-Instrument/mac-studio/Tihulu-Mac-Studio-Companion.zip"]
        containsObject:url.path ?: @""];
}

static const NSUInteger SetupFileLimit = 256000;

static BOOL validSetupData(NSData *data) {
    if (!data.length || data.length>SetupFileLimit) return NO;
    NSDictionary *file=[NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
    if (![file isKindOfClass:NSDictionary.class] || ![file[@"application"] isEqual:@"Tihulu Mac Studio"] ||
        ![file[@"version"] isEqual:@1]) return NO;
    NSDictionary *setup=file[@"setup"];
    return [setup isKindOfClass:NSDictionary.class] && [setup[@"version"] isEqual:@1] &&
        [setup[@"trackpad"] isKindOfClass:NSDictionary.class] && [setup[@"slots"] isKindOfClass:NSArray.class];
}

@interface Host : NSObject <NSApplicationDelegate,NSWindowDelegate,WKNavigationDelegate,WKScriptMessageHandler,NSTouchBarDelegate>
@end
@implementation Host {
    NSWindow *_window; WKWebView *_web; StudioStrip *_strip;
    StudioHardware *_hardware; StudioMIDI *_midi;
    BOOL _ready,_active,_locked,_barVisible,_sending,_editorActive;
    NSTouchBar *_webBar;
    NSUInteger _pageEpoch;
    NSMutableArray *_events;
    id _monitor;
    NSString *_preferredInput;
}
- (void)applicationDidFinishLaunching:(NSNotification *)note {
    [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    NSMenu *menu=[NSMenu new]; NSMenuItem *appItem=[menu addItemWithTitle:@"" action:nil keyEquivalent:@""];
    NSMenu *appMenu=[NSMenu new]; [appMenu addItemWithTitle:@"Quit Tihulu Mac Studio" action:@selector(terminate:) keyEquivalent:@"q"];
    appItem.submenu=appMenu; NSApp.mainMenu=menu;
    _events=[NSMutableArray array]; __weak Host *weak=self;
    StudioEvent events=^(NSDictionary *event){ [weak enqueue:event]; };
    _hardware=[[StudioHardware alloc] initWithEvents:events];
    _midi=[[StudioMIDI alloc] initWithEvents:events];
    _strip=[[StudioStrip alloc] initWithFrame:NSMakeRect(0,0,600,30)]; _strip.events=events;
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    [config.userContentController addScriptMessageHandler:self name:@"macStudio"];
    _web=[[WKWebView alloc] initWithFrame:NSZeroRect configuration:config]; _web.navigationDelegate=self;
    _window=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,1180,780)
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable
        backing:NSBackingStoreBuffered defer:NO];
    _window.title=@"Tihulu Mac Studio"; _window.delegate=self; _window.contentView=_web; [_window center];
    NSTouchBar *bar=[NSTouchBar new]; bar.delegate=self; bar.defaultItemIdentifiers=@[@"org.tihulu.macstudio.slots"];
    _webBar=bar; _window.touchBar=bar; _web.touchBar=bar;
    [_window makeKeyAndOrderFront:nil]; [NSApp activateIgnoringOtherApps:YES];
    _monitor=[NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskKeyDown|NSEventMaskLeftMouseDown|NSEventMaskLeftMouseUp|NSEventMaskPressure|NSEventMaskLeftMouseDragged|
        NSEventMaskRightMouseDown|NSEventMaskRightMouseUp|NSEventMaskScrollWheel handler:^NSEvent *(NSEvent *e) {
        Host *host=weak;
        if (!host) return e;
        if (host->_active && NSApp.active && host->_window.keyWindow) [host->_hardware observePointer:e];
        if (!host->_locked) return e;
        if (e.type==NSEventTypeKeyDown) { if (e.keyCode==53) { [host lockPointer:NO]; return nil; } return e; }
        return nil;
    }];
    [_web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:StartPage]]];
}
- (NSTouchBarItem *)touchBar:(NSTouchBar *)bar makeItemForIdentifier:(NSTouchBarItemIdentifier)identifier {
    if (![identifier isEqual:@"org.tihulu.macstudio.slots"]) return nil;
    NSCustomTouchBarItem *item=[[NSCustomTouchBarItem alloc] initWithIdentifier:identifier];
    item.view=_strip; return item;
}
- (void)enqueue:(NSDictionary *)event {
    NSString *type=event[@"type"];
    if ([type isEqual:@"touchbarPresence"]) { _barVisible=[event[@"available"] boolValue]; event=[_hardware devices]; }
    if ([event[@"type"] isEqual:@"devices"]) {
        NSMutableDictionary *data=[event mutableCopy]; data[@"touchBar"]=@(_barVisible); data[@"nativeEditor"]=@(MacStudioNativeEditorAvailable()); data[@"setupFiles"]=@YES; event=data;
    }
    if (!_ready) return;
    // No input is forwarded while the app is inactive. Stop-time empty frames and releases are delivered.
    if ([type isEqual:@"midiIn"] && (!NSApp.active || !_window.keyWindow)) return;
    if (!_active && ([type isEqual:@"lid"] ||
        ([type isEqual:@"contacts"] && [event[@"contacts"] count]) || ([type isEqual:@"touchbar"] && [event[@"down"] boolValue]))) return;
    if (_events.count>=512) {
        [_events removeAllObjects];
        if (_active) [self stop];
        else { [_midi panic]; [_events addObject:@{@"type":@"inputReset"}]; }
        [_events addObject:@{@"type":@"status",@"message":@"Input stopped because the web instrument is unresponsive."}];
    }
    [_events addObject:event]; [self drain];
}
- (void)drain {
    if (_sending || !_ready || !_events.count) return;
    NSArray *batch=[_events copy]; [_events removeAllObjects]; _sending=YES;
    NSUInteger generation=_pageEpoch;
    [_web callAsyncJavaScript:@"for (const detail of events) window.dispatchEvent(new CustomEvent('macstudio-native',{detail}));"
        arguments:@{@"events":batch} inFrame:nil inContentWorld:WKContentWorld.pageWorld
        completionHandler:^(id result,NSError *error){
            if (self->_pageEpoch!=generation) return;
            self->_sending=NO; [self drain];
        }];
}
- (void)lockPointer:(BOOL)flag {
    if (flag && (!_active || !NSApp.active || !_window.keyWindow)) return;
    if (_locked!=flag && CGAssociateMouseAndMouseCursorPosition(!flag)==kCGErrorSuccess) _locked=flag;
    [self enqueue:@{@"type":@"pointerLock",@"enabled":@(_locked)}];
}
- (void)stop {
    [_events removeAllObjects]; [self lockPointer:NO]; _active=NO;
    [_strip releaseTouches]; _strip.capturing=NO;
    [_hardware stop]; [_midi selectInput:@""]; [_midi panic];
    [self enqueue:@{@"type":@"inputReset"}]; [self enqueue:@{@"type":@"capture",@"active":@NO}];
}
- (void)report {
    [self enqueue:_hardware.devices]; [_midi publishPorts];
    [self enqueue:@{@"type":@"capture",@"active":@(_active)}];
    [self enqueue:@{@"type":@"pointerLock",@"enabled":@(_locked)}];
}
- (void)chooseSetupFileForSaving:(BOOL)saving command:(NSDictionary *)command {
    if (_window.attachedSheet || _editorActive) return;
    NSData *exportData=nil;
    if (saving) {
        NSString *json=command[@"json"];
        if ([json isKindOfClass:NSString.class] && json.length<=SetupFileLimit)
            exportData=[json dataUsingEncoding:NSUTF8StringEncoding];
        if (!validSetupData(exportData)) {
            [self enqueue:@{@"type":@"setupFile",@"result":@"writeFailed"}]; return;
        }
    }
    NSSavePanel *panel;
    if (saving) {
        panel=[NSSavePanel savePanel];
        panel.nameFieldStringValue=@"tihulu-mac-studio.json";
    } else {
        NSOpenPanel *open=[NSOpenPanel openPanel];
        open.canChooseDirectories=NO; open.allowsMultipleSelection=NO; panel=open;
    }
    panel.allowedFileTypes=@[@"json"];
    panel.allowsOtherFileTypes=NO;
    NSUInteger generation=_pageEpoch;
    [panel beginSheetModalForWindow:_window completionHandler:^(NSModalResponse response) {
        if (response!=NSModalResponseOK || generation!=self->_pageEpoch || !self->_ready || !trusted(self->_web.URL)) return;
        NSURL *url=panel.URL;
        if (!url.isFileURL) return;
        if (saving) {
            BOOL saved=[exportData writeToURL:url options:NSDataWritingAtomic error:NULL];
            [self enqueue:@{@"type":@"setupFile",@"result":saved?@"saved":@"writeFailed"}];
        } else {
            NSNumber *regular=nil, *size=nil;
            [url getResourceValue:&regular forKey:NSURLIsRegularFileKey error:NULL];
            [url getResourceValue:&size forKey:NSURLFileSizeKey error:NULL];
            BOOL readable=regular.boolValue && size.unsignedLongLongValue>0 && size.unsignedLongLongValue<=SetupFileLimit;
            NSFileHandle *file=readable ? [NSFileHandle fileHandleForReadingFromURL:url error:NULL] : nil;
            NSData *data=[file readDataUpToLength:SetupFileLimit+1 error:NULL];
            [file closeAndReturnError:NULL];
            NSString *json=data.length==size.unsignedLongLongValue && validSetupData(data)
                ? [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] : nil;
            if (json) [self enqueue:@{@"type":@"setupFile",@"result":@"imported",@"json":json}];
            else [self enqueue:@{@"type":@"setupFile",@"result":@"invalid"}];
        }
    }];
}
- (void)userContentController:(WKUserContentController *)ctrl didReceiveScriptMessage:(WKScriptMessage *)message {
    if (!_ready || !message.frameInfo.mainFrame || message.webView!=_web ||
        !trusted(message.frameInfo.request.URL) || !trusted(_web.URL) || ![message.body isKindOfClass:NSDictionary.class]) return;
    NSDictionary *cmd=message.body; NSString *type=cmd[@"type"];
    if (![type isKindOfClass:NSString.class]) return;
    if ([type isEqual:@"status"]) { [self report]; return; }
    if ([type isEqual:@"stop"]) { [self stop]; [self resumeMIDI]; return; }
    if ([type isEqual:@"touchbarState"]) { [_strip applyState:cmd]; return; }
    if ([type isEqual:@"touchbarLayout"]) {
        NSArray *items=cmd[@"items"]; NSMutableArray *accepted=[NSMutableArray array];
        if ([items isKindOfClass:NSArray.class] && items.count && items.count<=17) {
            for (NSDictionary *item in items) {
                if (![item isKindOfClass:NSDictionary.class] || ![item[@"label"] isKindOfClass:NSString.class] || [item[@"label"] length]>96) return;
                NSArray *names=item[@"labels"] ?: @[], *black=item[@"black"] ?: @[];
                if (![names isKindOfClass:NSArray.class] || ![black isKindOfClass:NSArray.class] || names.count>32 || black.count>32) return;
                for (id n in names) if (![n isKindOfClass:NSString.class] || [n length]>64) return;
                for (id b in black) if (![b isKindOfClass:NSNumber.class]) return;
                id weight=item[@"weight"]; double w=[weight isKindOfClass:NSNumber.class]?[weight doubleValue]:1;
                if (!isfinite(w) || w<=0 || w>32) return;
                [accepted addObject:@{@"kind":[item[@"kind"] isKindOfClass:NSString.class]?item[@"kind"]:@"control",
                      @"label":item[@"label"],@"style":[item[@"style"] isKindOfClass:NSString.class]?item[@"style"]:@"slider",
                      @"weight":@(w),@"labels":names,@"black":black}];
            }
        } else {
            NSArray *labels=cmd[@"labels"];
            if (![labels isKindOfClass:NSArray.class] || !labels.count || labels.count>17) return;
            for (id label in labels) {
                if (![label isKindOfClass:NSString.class] || [label length]>96) return;
                [accepted addObject:@{@"kind":@"control",@"label":label,@"weight":@1}];
            }
        }
        _strip.items=accepted; return;
    }
    if (!NSApp.active || !_window.keyWindow) return;
    if ([type isEqual:@"openSetupFile"] || [type isEqual:@"saveSetupFile"]) {
        [self chooseSetupFileForSaving:[type isEqual:@"saveSetupFile"] command:cmd]; return;
    }
    if ([type isEqual:@"openNativeEditor"]) {
        NSString *section=cmd[@"section"];
        if (![@[@"trackpad",@"mouse",@"helper",@"lid",@"touchbar"] containsObject:section ?: @""]) return;
        [self stop]; _editorActive=YES;
        if (!MacStudioOpenNativeEditor(section)) {
            _editorActive=NO; [self resumeMIDI];
            [self enqueue:@{@"type":@"status",@"message":@"The original device editor could not open in this build."}];
        }
        return;
    }
    if (_editorActive && [type isEqual:@"start"]) [self returnFromEditor];
    if (_editorActive) return;
    if ([type isEqual:@"midi"] && [cmd[@"port"] isKindOfClass:NSString.class] && [cmd[@"bytes"] isKindOfClass:NSArray.class]) {
        [_midi send:cmd[@"bytes"] to:cmd[@"port"]]; return;
    }
    if ([type isEqual:@"midiInput"] && [cmd[@"port"] isKindOfClass:NSString.class]) {
        _preferredInput=[cmd[@"port"] copy]; [self resumeMIDI]; return;
    }
    if ([type isEqual:@"start"]) { _active=YES; _strip.capturing=YES; [_hardware start]; [self report]; return; }
    if ([type isEqual:@"panic"]) { [_hardware mute]; [_midi panic]; return; }
    if (!_active) return;
    if ([type isEqual:@"hapticTone"]) { [_hardware tone:cmd]; return; }
    if ([type isEqual:@"hapticGain"] && [cmd[@"value"] isKindOfClass:NSNumber.class]) { [_hardware setHapticGain:[cmd[@"value"] doubleValue]]; return; }
    if ([type isEqual:@"pointerLock"] && [cmd[@"enabled"] isKindOfClass:NSNumber.class]) [self lockPointer:[cmd[@"enabled"] boolValue]];
    else if ([type isEqual:@"haptic"] && [@[@"generic",@"alignment",@"levelChange"] containsObject:cmd[@"pattern"] ?: @""])
        [_hardware pulse:cmd[@"pattern"]];

}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))reply {
    NSURL *url=action.request.URL;
    if (action.targetFrame.mainFrame && trusted(url)) { reply(WKNavigationActionPolicyAllow); return; }
    BOOL userLink=action.navigationType==WKNavigationTypeLinkActivated && action.sourceFrame.mainFrame &&
        trusted(action.sourceFrame.request.URL) && publicStudioLink(url);
    reply(WKNavigationActionPolicyCancel);
    if (userLink) [NSWorkspace.sharedWorkspace openURL:url];
}
- (void)webView:(WKWebView *)web didStartProvisionalNavigation:(WKNavigation *)navigation {
    _ready=NO; _preferredInput=nil; _pageEpoch++; _sending=NO; [_events removeAllObjects]; [self stop];
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
    _ready=trusted(web.URL);
    if (_ready) [self report];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web {
    _ready=NO; [self stop]; [web reload];
}
- (void)returnFromEditor {
    if (!_editorActive) return;
    _editorActive=NO; MacStudioCloseNativeEditor();
    _window.touchBar=_webBar; _web.touchBar=_webBar;
    [self resumeMIDI]; [self report];
}
- (void)resumeMIDI {
    if (!_editorActive && _ready && NSApp.active && _window.keyWindow) [_midi selectInput:_preferredInput ?: @""];
}
- (void)applicationDidBecomeActive:(NSNotification *)notification { [self resumeMIDI]; }
- (void)windowDidBecomeKey:(NSNotification *)notification {
    if (_editorActive) [self returnFromEditor]; else [self resumeMIDI];
}
- (void)applicationDidResignActive:(NSNotification *)notification { [self stop]; }
- (void)windowDidResignKey:(NSNotification *)notification { [self stop]; }
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return YES; }
- (void)applicationWillTerminate:(NSNotification *)notification { [self stop]; MacStudioCloseNativeEditor(); if (_monitor) [NSEvent removeMonitor:_monitor]; }
@end

int main(int argc,const char **argv) {
    @autoreleasepool {
        NSApplication *app=NSApplication.sharedApplication; __attribute__((objc_precise_lifetime)) Host *host=[Host new]; app.delegate=host;
        [app run]; (void)host;
    }
    return 0;
}
