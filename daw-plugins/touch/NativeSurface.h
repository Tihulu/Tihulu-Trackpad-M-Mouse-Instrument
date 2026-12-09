// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "TouchRouting.h"
#include <functional>
namespace tihulu::touch {
struct NativeActions {
    std::function<void(Event)> event;
    std::function<void()> cancel;
};
void* makeNativeSurface(bool swipe, NativeActions);
void resetNativeSurface(void*);
void tickNativeSurface(void*);
void destroyNativeSurface(void*);
}
