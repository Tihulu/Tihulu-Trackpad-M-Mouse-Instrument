// SPDX-License-Identifier: AGPL-3.0-or-later
#import <AppKit/AppKit.h>
#include <dlfcn.h>
static NSString *MacStudioEditorLibrary(void) {
    return [NSBundle.mainBundle.privateFrameworksPath stringByAppendingPathComponent:@"libMacStudioDeviceEditor.dylib"];
}
static BOOL MacStudioNativeEditorAvailable(void) {
    return [[NSFileManager defaultManager] fileExistsAtPath:MacStudioEditorLibrary()];
}
static void *MacStudioEditorHandle;
static BOOL MacStudioOpenNativeEditor(NSString *section) {
    if (![section isKindOfClass:NSString.class]) return NO;
    NSUInteger i=[@[@"trackpad",@"mouse",@"helper",@"lid",@"touchbar"] indexOfObject:section];
    if (i==NSNotFound) return NO;
    if (!MacStudioEditorHandle) MacStudioEditorHandle=dlopen(MacStudioEditorLibrary().fileSystemRepresentation, RTLD_NOW|RTLD_LOCAL);
    if (!MacStudioEditorHandle) return NO;
    int32_t (*openEditor)(int32_t)=dlsym(MacStudioEditorHandle,"tihulu_mac_open_device_editor");
    return openEditor && openEditor((int32_t)i)==1;
}
static void MacStudioCloseNativeEditor(void) {
    if (!MacStudioEditorHandle) return;
    void (*closeEditor)(void)=dlsym(MacStudioEditorHandle,"tihulu_mac_close_device_editor");
    if (closeEditor) closeEditor();
}
