add_executable(controller_routing_tests ../controllers/ControllerRoutingTests.cpp)
target_compile_features(controller_routing_tests PRIVATE cxx_std_17)
add_test(NAME controller_routing COMMAND controller_routing_tests)

juce_add_console_app(TihuluPluginHostCheck PRODUCT_NAME "Tihulu Plugin Host Check")
target_sources(TihuluPluginHostCheck PRIVATE HostCheck.cpp StudioMidiTests.cpp)
add_test(NAME studio_midi COMMAND TihuluPluginHostCheck --test-midi)
target_compile_features(TihuluPluginHostCheck PRIVATE cxx_std_17)
target_compile_definitions(TihuluPluginHostCheck PRIVATE
    JUCE_PLUGINHOST_VST3=1 JUCE_USE_CURL=0 JUCE_WEB_BROWSER=0)
target_link_libraries(TihuluPluginHostCheck PRIVATE juce::juce_audio_processors_headless)
set_target_properties(TihuluPluginHostCheck PROPERTIES
    C_VISIBILITY_PRESET hidden CXX_VISIBILITY_PRESET hidden
    OBJCXX_VISIBILITY_PRESET hidden VISIBILITY_INLINES_HIDDEN TRUE)
option(TIHULU_HOST_CHECK_SCALE_ONLY "Build the Scale host diagnostic before the remaining bundles" OFF)
if(TIHULU_HOST_CHECK_SCALE_ONLY)
    add_dependencies(TihuluPluginHostCheck TihuluScalePiano_VST3)
elseif(WIN32)
    add_dependencies(TihuluPluginHostCheck TihuluPocketStudioFX_VST3 TihuluGamepadStudioFX_VST3)
else()
    add_dependencies(TihuluPluginHostCheck
    TihuluScalePiano_VST3 TihuluTouchBar_VST3 TihuluLidPedal_VST3
    TihuluHandStudioFX_VST3 TihuluPocketStudioFX_VST3 TihuluGamepadStudioFX_VST3
    TihuluTouchInstrument_VST3 TihuluTouchHelper_VST3 TihuluVocalHaptics_VST3)
endif()

get_target_property(scale_bundle TihuluScalePiano_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(touch_bundle TihuluTouchBar_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(lid_bundle TihuluLidPedal_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(hand_bundle TihuluHandStudioFX_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(pocket_bundle TihuluPocketStudioFX_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(gamepad_bundle TihuluGamepadStudioFX_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(surface_bundle TihuluTouchInstrument_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(helper_bundle TihuluTouchHelper_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
get_target_property(vocal_bundle TihuluVocalHaptics_VST3 JUCE_PLUGIN_ARTEFACT_FILE)
add_test(NAME ScaleHostRoundTrip COMMAND TihuluPluginHostCheck --scale-only "${scale_bundle}")
set_tests_properties(ScaleHostRoundTrip PROPERTIES TIMEOUT 30)
add_test(NAME StudioPairHostRoundTrip
    COMMAND TihuluPluginHostCheck --pocket "${pocket_bundle}" --gamepad "${gamepad_bundle}")
add_test(NAME TouchHelperVocalHostRoundTrip
    COMMAND TihuluPluginHostCheck --touch-vocal "${surface_bundle}" "${helper_bundle}" "${vocal_bundle}")

add_test(NAME DAWPluginHostRoundTrip
    COMMAND TihuluPluginHostCheck --scale "${scale_bundle}" --touch "${touch_bundle}" --lid "${lid_bundle}"
        --hand "${hand_bundle}" --pocket "${pocket_bundle}" --gamepad "${gamepad_bundle}")

set(TIHULU_VST3_VALIDATOR "" CACHE FILEPATH "Path to Steinberg's VST3 validator executable")
if(TIHULU_VST3_VALIDATOR)
    foreach(instrument IN ITEMS scale touch lid hand pocket gamepad surface helper vocal)
        add_test(NAME vst3_sdk_${instrument}
            COMMAND "${TIHULU_VST3_VALIDATOR}" -e "${${instrument}_bundle}")
    endforeach()
endif()

add_executable(TihuluStudioBridgeCheck StudioBridgeCheck.cpp)
target_compile_features(TihuluStudioBridgeCheck PRIVATE cxx_std_17)
target_compile_definitions(TihuluStudioBridgeCheck PRIVATE JUCE_GLOBAL_MODULE_SETTINGS_INCLUDED=1)
target_include_directories(TihuluStudioBridgeCheck PRIVATE "$<TARGET_PROPERTY:TihuluHandStudioFX,INCLUDE_DIRECTORIES>")
target_link_libraries(TihuluStudioBridgeCheck PRIVATE TihuluHandStudioFX)
add_dependencies(TihuluStudioBridgeCheck TihuluStudioEditors)
add_test(NAME studio_http_to_processor COMMAND TihuluStudioBridgeCheck "${editor_archive}")

add_executable(TihuluGamepadReturnCheck StudioBridgeCheck.cpp)
target_compile_features(TihuluGamepadReturnCheck PRIVATE cxx_std_17)
target_compile_definitions(TihuluGamepadReturnCheck PRIVATE JUCE_GLOBAL_MODULE_SETTINGS_INCLUDED=1 TIHULU_TEST_GAMEPAD_RETURN=1)
target_include_directories(TihuluGamepadReturnCheck PRIVATE "$<TARGET_PROPERTY:TihuluGamepadStudioFX,INCLUDE_DIRECTORIES>")
target_link_libraries(TihuluGamepadReturnCheck PRIVATE TihuluGamepadStudioFX)
add_dependencies(TihuluGamepadReturnCheck TihuluStudioEditors)
add_test(NAME gamepad_daw_rumble_return COMMAND TihuluGamepadReturnCheck "${editor_archive}")

if(APPLE)
    add_executable(TihuluMacGamepadViewCheck MacGamepadViewCheck.mm)
    set_target_properties(TihuluMacGamepadViewCheck PROPERTIES OBJCXX_STANDARD 17 OBJCXX_STANDARD_REQUIRED YES)
    target_compile_definitions(TihuluMacGamepadViewCheck PRIVATE JUCE_GLOBAL_MODULE_SETTINGS_INCLUDED=1)
    target_include_directories(TihuluMacGamepadViewCheck PRIVATE "$<TARGET_PROPERTY:TihuluGamepadStudioFX,INCLUDE_DIRECTORIES>")
    target_link_libraries(TihuluMacGamepadViewCheck PRIVATE TihuluGamepadStudioFX "-framework AppKit")
    add_dependencies(TihuluMacGamepadViewCheck TihuluGamepadStudioFX_VST3)
    add_test(NAME mac_gamepad_editor_lease COMMAND TihuluMacGamepadViewCheck "${gamepad_bundle}/Contents/Resources/tihulu-editor.zip")
    set_tests_properties(mac_gamepad_editor_lease PROPERTIES TIMEOUT 75)
endif()
if(APPLE)
    add_executable(TihuluPocketSystemMidiCheck ../studios/pocket/TestSystemMidiMac.mm)
    set_target_properties(TihuluPocketSystemMidiCheck PROPERTIES OBJCXX_STANDARD 17 OBJCXX_STANDARD_REQUIRED YES)
    target_link_libraries(TihuluPocketSystemMidiCheck PRIVATE "-framework AppKit")
else()
    add_executable(TihuluPocketSystemMidiCheck ../studios/pocket/TestSystemMidi.cpp)
endif()
target_compile_features(TihuluPocketSystemMidiCheck PRIVATE cxx_std_17)
target_compile_definitions(TihuluPocketSystemMidiCheck PRIVATE JUCE_GLOBAL_MODULE_SETTINGS_INCLUDED=1)
target_include_directories(TihuluPocketSystemMidiCheck PRIVATE "$<TARGET_PROPERTY:TihuluPocketStudioFX,INCLUDE_DIRECTORIES>")
target_link_libraries(TihuluPocketSystemMidiCheck PRIVATE TihuluPocketStudioFX)
add_dependencies(TihuluPocketSystemMidiCheck TihuluStudioEditors)
add_test(NAME pocket_system_midi COMMAND TihuluPocketSystemMidiCheck "${editor_archive}")
set_tests_properties(pocket_system_midi PROPERTIES TIMEOUT 45)
find_program(TIHULU_NODE node)
if(TIHULU_NODE)
    add_test(NAME studio_song_source_links COMMAND "${TIHULU_NODE}"
        --test "${CMAKE_CURRENT_SOURCE_DIR}/../studios/test-song-source-links.mjs")
    add_test(NAME pocket_bluetooth_disconnect COMMAND "${TIHULU_NODE}"
        --test "${CMAKE_CURRENT_SOURCE_DIR}/../studios/pocket/test-bluetooth.mjs")
endif()
