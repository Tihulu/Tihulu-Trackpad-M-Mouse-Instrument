cmake_minimum_required(VERSION 3.22)
project(TihuluDAWPlugins VERSION 0.3.2 LANGUAGES C CXX)

if(APPLE)
    enable_language(OBJCXX)
endif()

if(POLICY CMP0135)
    cmake_policy(SET CMP0135 NEW)
endif()
include(FetchContent)
# JUCE 8.0.14. For an offline build, set FETCHCONTENT_SOURCE_DIR_JUCE to this revision.
FetchContent_Declare(JUCE
    URL https://codeload.github.com/juce-framework/JUCE/tar.gz/2cdfca8feb300fb424002ba2c2751569e5bacb64
    URL_HASH SHA256=814019716960a16f8f850a1593eeb56e2f21910aff2d673f7d3513b4ebaf251d)
FetchContent_MakeAvailable(JUCE)
include(CTest)

set(plugin_formats VST3)
if(APPLE)
    list(APPEND plugin_formats AU)
endif()

function(tihulu_plugin target title code)
    set(studio_web 0)
    if(APPLE AND target MATCHES "StudioFX$")
        set(studio_web 1)
    endif()
    juce_add_plugin(${target}
        COMPANY_NAME "Tihulu"
        BUNDLE_ID "com.tihulu.plugins.${target}"
        PLUGIN_MANUFACTURER_CODE TiHu
        PLUGIN_CODE ${code}
        FORMATS ${plugin_formats}
        PRODUCT_NAME "${title}"
        COPY_PLUGIN_AFTER_BUILD FALSE
        NEEDS_MIDI_INPUT TRUE
        ${ARGN})
    # JUCE's C/CXX visibility settings do not cover .mm files when OBJCXX
    # is enabled. Keep its private C++ data tables local to each bundle;
    # otherwise dyld can coalesce a var table with a JUCE-based host and
    # return the host's static emptyString to the plug-in's deallocator.
    set_target_properties(${target} PROPERTIES
        C_VISIBILITY_PRESET hidden CXX_VISIBILITY_PRESET hidden
        OBJCXX_VISIBILITY_PRESET hidden VISIBILITY_INLINES_HIDDEN TRUE)
    foreach(format IN LISTS plugin_formats)
        set_target_properties(${target}_${format} PROPERTIES
            C_VISIBILITY_PRESET hidden CXX_VISIBILITY_PRESET hidden
            OBJCXX_VISIBILITY_PRESET hidden VISIBILITY_INLINES_HIDDEN TRUE)
    endforeach()
    target_compile_features(${target} PRIVATE cxx_std_17)
    target_compile_definitions(${target} PUBLIC
        JUCE_WEB_BROWSER=${studio_web} JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
    target_link_libraries(${target} PRIVATE juce::juce_audio_processors)
endfunction()

tihulu_plugin(TihuluScalePiano "Tihulu Scale Piano" TScP
    IS_SYNTH TRUE EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    AU_MAIN_TYPE kAudioUnitType_MusicDevice VST3_CATEGORIES Instrument Synth)
target_sources(TihuluScalePiano PRIVATE scale/Plugin.cpp)
target_link_libraries(TihuluScalePiano PRIVATE juce::juce_audio_utils)
include(scale/ScaleCatalog.cmake)
tihulu_add_scale_catalog(TihuluScalePiano)

function(tihulu_controller target title code is_touch_bar)
    tihulu_plugin(${target} "${title}" ${code}
        NEEDS_MIDI_OUTPUT TRUE IS_MIDI_EFFECT TRUE
        AU_MAIN_TYPE kAudioUnitType_MIDIProcessor VST3_CATEGORIES Fx Tools)
    target_sources(${target} PRIVATE controllers/Plugin.cpp)
    target_compile_definitions(${target} PRIVATE TIHULU_TOUCH_BAR=${is_touch_bar})
    if(APPLE)
        target_sources(${target} PRIVATE controllers/MacHardware.mm)
        set_target_properties(${target} PROPERTIES OBJCXX_STANDARD 17 OBJCXX_STANDARD_REQUIRED YES)
        set_source_files_properties(controllers/MacHardware.mm PROPERTIES COMPILE_OPTIONS "-fobjc-arc")
        target_link_libraries(${target} PRIVATE "-framework AppKit" "-framework IOKit" "-framework CoreFoundation")
    endif()
endfunction()

tihulu_controller(TihuluTouchBar "Tihulu Touch Bar" TTBr 1)
tihulu_controller(TihuluLidPedal "Tihulu Lid Pedal" TLid 0)

include(studios/Studios.cmake)
include(touch/Targets.cmake)
tihulu_add_touch_plugins()
include(vocal-haptics/Targets.cmake)

if(BUILD_TESTING)
    tihulu_add_scale_tests()
    add_subdirectory(tests)
endif()
