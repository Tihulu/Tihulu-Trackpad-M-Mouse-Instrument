// SPDX-License-Identifier: AGPL-3.0-or-later
#import "Bridge.h"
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

@interface Host : NSObject <NSApplicationDelegate,NSWindowDelegate,WKNavigationDelegate,WKScriptMessageHandler,NSTouchBarDelegate>
@end
@implementation Host {
    NSWindow *_window; WKWebView *_web; StudioStrip *_strip;
    StudioHardware *_hardware; StudioMIDI *_midi;
    BOOL _ready,_active,_locked,_barVisible,_sending;
    NSUInteger _pageEpoch;
    NSMutableArray *_events;
    id _monitor;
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
    _window.touchBar=bar; _web.touchBar=bar;
    [_window makeKeyAndOrderFront:nil]; [NSApp activateIgnoringOtherApps:YES];
    _monitor=[NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskKeyDown|NSEventMaskLeftMouseDown|NSEventMaskLeftMouseUp|
        NSEventMaskRightMouseDown|NSEventMaskRightMouseUp|NSEventMaskScrollWheel handler:^NSEvent *(NSEvent *e) {
        Host *host=weak;
        if (!host || !host->_locked) return e;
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
        NSMutableDictionary *data=[event mutableCopy]; data[@"touchBar"]=@(_barVisible); event=data;
    }
    if (!_ready) return;
    // No input is forwarded while the app is inactive. Stop-time empty frames and releases are delivered.
    if (!_active && ([type isEqual:@"midiIn"] || [type isEqual:@"lid"] ||
        ([type isEqual:@"contacts"] && [event[@"contacts"] count]) || ([type isEqual:@"touchbar"] && [event[@"down"] boolValue]))) return;
    if (_events.count>=512) {
        [_events removeAllObjects];
        if (_active) [self stop];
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
    [self lockPointer:NO]; _active=NO;
    [_strip releaseTouches]; _strip.capturing=NO;
    [_hardware stop]; [_midi selectInput:@""]; [_midi panic];
    [self enqueue:@{@"type":@"inputReset"}]; [self enqueue:@{@"type":@"capture",@"active":@NO}];
}
- (void)report {
    [self enqueue:_hardware.devices]; [_midi publishPorts];
    [self enqueue:@{@"type":@"capture",@"active":@(_active)}];
    [self enqueue:@{@"type":@"pointerLock",@"enabled":@(_locked)}];
}
- (void)userContentController:(WKUserContentController *)ctrl didReceiveScriptMessage:(WKScriptMessage *)message {
    if (!_ready || !message.frameInfo.mainFrame || message.webView!=_web ||
        !trusted(message.frameInfo.request.URL) || !trusted(_web.URL) || ![message.body isKindOfClass:NSDictionary.class]) return;
    NSDictionary *cmd=message.body; NSString *type=cmd[@"type"];
    if (![type isKindOfClass:NSString.class]) return;
    if ([type isEqual:@"status"]) { [self report]; return; }
    if ([type isEqual:@"stop"]) { [self stop]; return; }
    if ([type isEqual:@"touchbarLayout"] && [cmd[@"labels"] isKindOfClass:NSArray.class]) {
        NSArray *labels=cmd[@"labels"]; if (labels.count<1 || labels.count>16) return;
        for (id label in labels) if (![label isKindOfClass:NSString.class] || [label length]>64) return;
        _strip.labels=labels; return;
    }
    if (!NSApp.active || !_window.keyWindow) return;
    if ([type isEqual:@"start"]) { _active=YES; _strip.capturing=YES; [_hardware start]; [self report]; return; }
    if ([type isEqual:@"panic"]) { [_midi panic]; return; }
    if (!_active) return;
    if ([type isEqual:@"pointerLock"] && [cmd[@"enabled"] isKindOfClass:NSNumber.class]) [self lockPointer:[cmd[@"enabled"] boolValue]];
    else if ([type isEqual:@"haptic"] && [@[@"generic",@"alignment",@"levelChange"] containsObject:cmd[@"pattern"] ?: @""])
        [_hardware pulse:cmd[@"pattern"]];
    else if ([type isEqual:@"midi"] && [cmd[@"port"] isKindOfClass:NSString.class] && [cmd[@"bytes"] isKindOfClass:NSArray.class])
        [_midi send:cmd[@"bytes"] to:cmd[@"port"]];
    else if ([type isEqual:@"midiInput"] && [cmd[@"port"] isKindOfClass:NSString.class]) [_midi selectInput:cmd[@"port"]];
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))reply {
    reply(action.targetFrame.mainFrame && trusted(action.request.URL) ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView *)web didStartProvisionalNavigation:(WKNavigation *)navigation {
    _ready=NO; _pageEpoch++; _sending=NO; [_events removeAllObjects]; [self stop];
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
    _ready=trusted(web.URL);
    if (_ready) [self report];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web {
    _ready=NO; [self stop]; [web reload];
}
- (void)applicationDidResignActive:(NSNotification *)notification { [self stop]; }
- (void)windowDidResignKey:(NSNotification *)notification { if(_active || _locked) [self stop]; }
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return YES; }
- (void)applicationWillTerminate:(NSNotification *)notification { [self stop]; if (_monitor) [NSEvent removeMonitor:_monitor]; }
@end

int main(int argc,const char **argv) {
    @autoreleasepool {
        NSApplication *app=NSApplication.sharedApplication; Host *host=[Host new]; app.delegate=host;
        [app run]; (void)host;
    }
    return 0;
}
