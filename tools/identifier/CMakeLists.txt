cmake_minimum_required(VERSION 3.16)
project(identifier CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(PkgConfig REQUIRED)
pkg_check_modules(LIBPQ REQUIRED libpq)
pkg_check_modules(CURL REQUIRED libcurl)

add_executable(identifier
    src/main.cpp
    src/db.cpp
    src/identify.cpp
)

target_include_directories(identifier PRIVATE
    ${LIBPQ_INCLUDE_DIRS}
    ${CURL_INCLUDE_DIRS}
    src/
)

target_link_libraries(identifier PRIVATE
    ${LIBPQ_LIBRARIES}
    ${CURL_LIBRARIES}
)
