tihulu_plugin(TihuluVocalHaptics "Tihulu Vocal Haptics" TVHp
    IS_SYNTH TRUE EDITOR_WANTS_KEYBOARD_FOCUS TRUE
    AU_MAIN_TYPE kAudioUnitType_MusicDevice VST3_CATEGORIES Instrument Synth)
target_sources(TihuluVocalHaptics PRIVATE vocal-haptics/Plugin.cpp)
include(${CMAKE_CURRENT_LIST_DIR}/../dictation/Dictation.cmake)
tihulu_add_dictation(TihuluVocalHaptics)
if(APPLE)
    set(native_dir "${CMAKE_CURRENT_LIST_DIR}/native")
    set(motor_lib "${CMAKE_CURRENT_BINARY_DIR}/libTihuluVocalMotor.dylib")
    file(GLOB_RECURSE motor_sources CONFIGURE_DEPENDS
        "${native_dir}/*.swift" "${CMAKE_CURRENT_SOURCE_DIR}/../studio/Sources/*.swift"
        "${CMAKE_CURRENT_SOURCE_DIR}/../studio/Sources/*.c" "${CMAKE_CURRENT_SOURCE_DIR}/../studio/Sources/*.h")
    add_custom_command(OUTPUT "${motor_lib}"
        COMMAND bash "${native_dir}/build-motor.sh" "${native_dir}"
                "${CMAKE_CURRENT_BINARY_DIR}/swift-vocal" "${motor_lib}" ${CMAKE_OSX_ARCHITECTURES}
        DEPENDS ${motor_sources} "${native_dir}/build-motor.sh" "${CMAKE_CURRENT_SOURCE_DIR}/../studio/Package.swift"
        VERBATIM)
    add_custom_target(TihuluVocalMotorBuild DEPENDS "${motor_lib}")
    foreach(format IN LISTS plugin_formats)
        set(wrapper "TihuluVocalHaptics_${format}")
        add_dependencies(${wrapper} TihuluVocalMotorBuild)
        if(CMAKE_GENERATOR MATCHES "Ninja|Makefiles")
            set_property(TARGET ${wrapper} APPEND PROPERTY LINK_DEPENDS "${motor_lib}")
        endif()
        get_target_property(bundle ${wrapper} JUCE_PLUGIN_ARTEFACT_FILE)
        add_custom_command(TARGET ${wrapper} POST_BUILD
            COMMAND ${CMAKE_COMMAND} -E make_directory "${bundle}/Contents/Frameworks"
            COMMAND ${CMAKE_COMMAND} -E copy_if_different "${motor_lib}" "${bundle}/Contents/Frameworks/libTihuluVocalMotor.dylib"
            COMMAND /usr/bin/codesign --force --sign - "${bundle}" VERBATIM)
    endforeach()
endif()
if(BUILD_TESTING)
    add_executable(vocal_haptics_tests vocal-haptics/PerformanceTests.cpp)
    target_compile_features(vocal_haptics_tests PRIVATE cxx_std_17)
    add_test(NAME vocal_haptics_performance COMMAND vocal_haptics_tests)
endif()
