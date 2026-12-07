// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>
#include <dlfcn.h>

int main(int argc, const char **argv) {
    @autoreleasepool {
        if (argc != 3) return 2;
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];
        [NSApp finishLaunching];
        void *library=dlopen(argv[1],RTLD_NOW | RTLD_LOCAL);
        if (!library) { fprintf(stderr,"%s\n",dlerror()); return 1; }
        int32_t (*openEditor)(int32_t)=dlsym(library,"tihulu_mac_open_device_editor");
        void (*closeEditor)(void)=dlsym(library,"tihulu_mac_close_device_editor");
        if (!openEditor || !closeEditor) return 1;
        for (int32_t route=0; route<5; ++route) {
            if (!openEditor(route)) return 1;
            [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.25]];
            NSWindow *window=nil;
            for (NSWindow *candidate in NSApp.windows)
                if ([candidate.title isEqual:@"Tihulu Instrument"] && candidate.visible) window=candidate;
            if (!window.contentViewController || !window.contentView.subviews.count) return 1;
            closeEditor();
        }
        puts("Opened and closed all five device routes in the original SwiftUI editor.");
        return 0;
    }
}
