cmake_minimum_required(VERSION 3.24)

project(NexusEngineV5 VERSION 5.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release CACHE STRING "Build type" FORCE)
endif()

option(NEXUS_NATIVE "Optimize for the build machine CPU (enables POPCNT/BMI/AVX2)" ON)

if(MSVC)
  add_compile_options(/W4 /permissive-)
else()
  add_compile_options(-Wall -Wextra -Wpedantic -Werror)
  if(NEXUS_NATIVE)
    add_compile_options(-march=native)
  endif()
endif()

file(READ "${CMAKE_SOURCE_DIR}/VERSION" NEXUS_VERSION_RAW)
string(STRIP "${NEXUS_VERSION_RAW}" NEXUS_VERSION)

function(nexus_configure target)
  target_include_directories(${target} PRIVATE "${CMAKE_SOURCE_DIR}/engine")
  target_compile_definitions(${target} PRIVATE "NEXUS_VERSION=\"${NEXUS_VERSION}\"")
  if(MINGW)
    target_link_options(${target} PRIVATE -static-libgcc -static-libstdc++)
  endif()
endfunction()

add_executable(nexus engine/main.cpp)
nexus_configure(nexus)

enable_testing()

add_executable(nexus_smoke tests/smoke_test.cpp)
nexus_configure(nexus_smoke)
add_test(NAME smoke COMMAND nexus_smoke)

add_executable(nexus_representation tests/representation_test.cpp)
nexus_configure(nexus_representation)
add_test(NAME representation COMMAND nexus_representation)

add_executable(nexus_movegen tests/movegen_test.cpp)
nexus_configure(nexus_movegen)
add_test(NAME movegen COMMAND nexus_movegen)

add_executable(nexus_search tests/search_test.cpp)
nexus_configure(nexus_search)
add_test(NAME search COMMAND nexus_search)

add_executable(nexus_nnue tests/nnue_test.cpp)
nexus_configure(nexus_nnue)
add_test(NAME nnue COMMAND nexus_nnue)
set_tests_properties(nnue PROPERTIES WORKING_DIRECTORY "${CMAKE_SOURCE_DIR}")

add_executable(nexus_eval tests/eval_test.cpp)
nexus_configure(nexus_eval)
add_test(NAME eval COMMAND nexus_eval)

add_executable(nexus_uci tests/uci_test.cpp)
nexus_configure(nexus_uci)
add_test(NAME uci COMMAND nexus_uci)
