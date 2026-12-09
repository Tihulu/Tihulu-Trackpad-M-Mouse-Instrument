function(tihulu_add_scale_catalog target)
    find_package(Python3 REQUIRED COMPONENTS Interpreter)
    set(source "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/../../studio/Resources/gesture-player/scale-catalog.mjs")
    set(generator "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/generate_catalog.py")
    set(output "${CMAKE_CURRENT_BINARY_DIR}/scale-catalogue/ScaleCatalogue.h")
    add_custom_command(OUTPUT "${output}"
        COMMAND "${Python3_EXECUTABLE}" "${generator}" "${source}" "${output}"
        DEPENDS "${source}" "${generator}" VERBATIM)
    target_sources(${target} PRIVATE "${output}")
    target_include_directories(${target} PRIVATE "${CMAKE_CURRENT_BINARY_DIR}/scale-catalogue")
endfunction()

function(tihulu_add_scale_tests)
    add_executable(tihulu_scale_tests "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/ScaleEngineTests.cpp")
    target_compile_features(tihulu_scale_tests PRIVATE cxx_std_17)
    # The piano target is the sole generator of the shared catalogue header.
    add_dependencies(tihulu_scale_tests TihuluScalePiano)
    target_include_directories(tihulu_scale_tests PRIVATE "${CMAKE_CURRENT_BINARY_DIR}/scale-catalogue")
    add_test(NAME scale_engine COMMAND tihulu_scale_tests)
    juce_add_console_app(tihulu_scale_panel_preset_tests PRODUCT_NAME "Tihulu Scale Panel Preset Tests")
    target_sources(tihulu_scale_panel_preset_tests PRIVATE "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/ScalePanelPresetTests.cpp")
    target_compile_features(tihulu_scale_panel_preset_tests PRIVATE cxx_std_17)
    target_compile_definitions(tihulu_scale_panel_preset_tests PRIVATE JUCE_USE_CURL=0)
    target_link_libraries(tihulu_scale_panel_preset_tests PRIVATE juce::juce_core)
    add_test(NAME scale_panel_presets COMMAND tihulu_scale_panel_preset_tests)
    # Reuse the instrument's compiled JUCE stack so this exercises the actual
    # editor/processor without compiling a second GUI implementation.
    add_executable(tihulu_scale_panel_interaction_tests "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/ScalePanelInteractionTests.cpp")
    target_compile_features(tihulu_scale_panel_interaction_tests PRIVATE cxx_std_17)
    target_include_directories(tihulu_scale_panel_interaction_tests PRIVATE $<TARGET_PROPERTY:TihuluScalePiano,INCLUDE_DIRECTORIES>)
    target_compile_definitions(tihulu_scale_panel_interaction_tests PRIVATE $<TARGET_PROPERTY:TihuluScalePiano,COMPILE_DEFINITIONS>)
    target_link_libraries(tihulu_scale_panel_interaction_tests PRIVATE TihuluScalePiano)
    # A display is required (xvfb-run is sufficient on Linux).
    add_test(NAME scale_panel_interaction COMMAND tihulu_scale_panel_interaction_tests)
    set_tests_properties(scale_panel_interaction PROPERTIES SKIP_RETURN_CODE 77)
endfunction()
