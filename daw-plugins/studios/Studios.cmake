find_package(Python3 REQUIRED COMPONENTS Interpreter)
set(TIHULU_HAND_VENDOR "" CACHE PATH "Offline MediaPipe runtime and model directory (verified by SHA-256)")
set(editor_dir "${CMAKE_CURRENT_SOURCE_DIR}/studios")
set(editor_archive "${CMAKE_CURRENT_BINARY_DIR}/tihulu-editor.zip")
set(studio_resources "${CMAKE_CURRENT_SOURCE_DIR}/../studio/Resources")
file(GLOB_RECURSE editor_sources CONFIGURE_DEPENDS
    "${editor_dir}/*.py" "${editor_dir}/*.js"
    "${studio_resources}/gesture-player/*" "${studio_resources}/published-studio-camera/*"
    "${studio_resources}/mobile-studio/*" "${studio_resources}/gamepad-studio/*" "${studio_resources}/shared/*")
set(vendor_args)
if(TIHULU_HAND_VENDOR)
    list(APPEND vendor_args --vendor "${TIHULU_HAND_VENDOR}")
endif()
add_custom_command(OUTPUT "${editor_archive}"
    COMMAND "${Python3_EXECUTABLE}" "${editor_dir}/bundle_editor.py" --out "${editor_archive}" ${vendor_args}
    DEPENDS ${editor_sources} "${studio_resources}/scale-piano/sound-bank.js"
        "${CMAKE_CURRENT_SOURCE_DIR}/../studio/scripts/prepare-hand-landmarker.py"
    VERBATIM)
add_custom_target(TihuluStudioEditors DEPENDS "${editor_archive}")

function(tihulu_studio target title code kind)
    tihulu_plugin(${target} "${title}" ${code}
        NEEDS_MIDI_OUTPUT TRUE IS_MIDI_EFFECT TRUE
        AU_MAIN_TYPE kAudioUnitType_MIDIProcessor VST3_CATEGORIES Fx Tools)
    target_sources(${target} PRIVATE studios/Plugin.cpp)
    target_compile_definitions(${target} PRIVATE TIHULU_STUDIO_PATH="${kind}")
    if(WIN32)
        target_link_libraries(${target} PRIVATE ws2_32)
        if(MSVC)
            target_compile_options(${target} PRIVATE /utf-8)
        endif()
    else()
        target_link_libraries(${target} PRIVATE ${CMAKE_DL_LIBS})
    endif()
    foreach(format IN LISTS plugin_formats)
        set(wrapper "${target}_${format}")
        add_dependencies(${wrapper} TihuluStudioEditors)
        if(CMAKE_GENERATOR MATCHES "Ninja|Makefiles")
            set_property(TARGET ${wrapper} APPEND PROPERTY LINK_DEPENDS "${editor_archive}")
        endif()
        get_target_property(bundle ${wrapper} JUCE_PLUGIN_ARTEFACT_FILE)
        add_custom_command(TARGET ${wrapper} POST_BUILD
            COMMAND ${CMAKE_COMMAND} -E make_directory "${bundle}/Contents/Resources"
            COMMAND ${CMAKE_COMMAND} -E copy_if_different "${editor_archive}" "${bundle}/Contents/Resources/tihulu-editor.zip"
            VERBATIM)
        if(APPLE)
            add_custom_command(TARGET ${wrapper} POST_BUILD
                COMMAND /usr/bin/codesign --force --sign - "${bundle}" VERBATIM)
        endif()
    endforeach()
endfunction()
tihulu_studio(TihuluHandStudioFX "Tihulu Hand Studio FX" THnd camera)
tihulu_studio(TihuluPocketStudioFX "Tihulu Pocket Studio FX" TPkt mobile-studio)
target_compile_definitions(TihuluPocketStudioFX PRIVATE TIHULU_POCKET_NATIVE_MIDI=1)
target_link_libraries(TihuluPocketStudioFX PRIVATE juce::juce_audio_devices)
if(APPLE)
    target_link_libraries(TihuluPocketStudioFX PRIVATE juce::juce_audio_utils)
elseif(WIN32)
    target_compile_definitions(TihuluPocketStudioFX PRIVATE JUCE_USE_WINRT_MIDI=1)
endif()
tihulu_studio(TihuluGamepadStudioFX "Tihulu Gamepad Studio FX" TGpd gamepad-studio)

if(APPLE)
    target_sources(TihuluGamepadStudioFX PRIVATE studios/gamepad/MacGamepadView.mm)
    target_compile_definitions(TihuluGamepadStudioFX PRIVATE TIHULU_NATIVE_GAMEPAD_VIEW=1)
    set_target_properties(TihuluGamepadStudioFX PROPERTIES OBJCXX_STANDARD 17 OBJCXX_STANDARD_REQUIRED YES)
    set_source_files_properties(studios/gamepad/MacGamepadView.mm PROPERTIES COMPILE_OPTIONS "-fobjc-arc")
    target_link_libraries(TihuluGamepadStudioFX PRIVATE "-framework GameController" "-framework CoreHaptics")
endif()
target_compile_definitions(TihuluGamepadStudioFX PRIVATE TIHULU_GAMEPAD_RUMBLE=1)
