cmake_minimum_required(VERSION 3.25)
project(bot_engine VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release)
endif()

option(ENGINE_SANITIZE "Compilar con AddressSanitizer + UBSan" OFF)
option(ENGINE_BUILD_TESTS "Compilar pruebas" ON)

# nlohmann/json: se usa la instalada o se descarga una versión fijada con hash (reproducible).
find_package(nlohmann_json 3.11 QUIET)
if(NOT nlohmann_json_FOUND)
  include(FetchContent)
  FetchContent_Declare(json
    URL https://github.com/nlohmann/json/releases/download/v3.11.3/json.tar.xz
    URL_HASH SHA256=d6c65aca6b1ed68e7a182f4757257b107ae403032760ed6ef121c9d55e81757d
    SYSTEM)
  FetchContent_MakeAvailable(json)
endif()

# Warnings como errores + endurecimiento. `-ffp-contract=off` evita FMA implícito para que los
# resultados coincidan bit a bit entre plataformas y con el motor Python.
function(engine_harden target)
  target_compile_options(${target} PRIVATE
    -Wall -Wextra -Wpedantic -Wconversion -Wsign-conversion -Wshadow -Wold-style-cast
    -Wnon-virtual-dtor -Woverloaded-virtual -Wnull-dereference -Wdouble-promotion -Wformat=2
    -Werror -ffp-contract=off -fstack-protector-strong -fno-strict-overflow)
  if(ENGINE_SANITIZE)
    target_compile_options(${target} PRIVATE -fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer -O1 -g)
    target_link_options(${target} PRIVATE -fsanitize=address,undefined)
  else()
    target_compile_options(${target} PRIVATE $<$<NOT:$<CONFIG:Debug>>:-D_FORTIFY_SOURCE=2>)
    target_link_options(${target} PRIVATE -pie -Wl,-z,relro,-z,now)
  endif()
endfunction()

add_library(engine_core STATIC src/ops.cpp src/protocol.cpp src/io.cpp)
target_include_directories(engine_core PUBLIC include)
target_link_libraries(engine_core PUBLIC nlohmann_json::nlohmann_json)
engine_harden(engine_core)

add_executable(bot-engine src/main.cpp)
target_link_libraries(bot-engine PRIVATE engine_core)
engine_harden(bot-engine)
install(TARGETS bot-engine RUNTIME DESTINATION bin)

if(ENGINE_BUILD_TESTS)
  enable_testing()
  add_executable(engine_tests tests/test_main.cpp)
  target_link_libraries(engine_tests PRIVATE engine_core)
  target_compile_definitions(engine_tests PRIVATE ENGINE_SPEC_DIR="${CMAKE_CURRENT_SOURCE_DIR}/../spec")
  engine_harden(engine_tests)
  add_test(NAME engine_tests COMMAND engine_tests)
endif()
