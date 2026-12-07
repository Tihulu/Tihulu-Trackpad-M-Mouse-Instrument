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
endfunction()
