#include "nexus/version.hpp"

#include <iostream>

int main() {
    if (nexus::engine_name() != "NEXUS") {
        std::cerr << "engine name mismatch\n";
        return 1;
    }
    if (nexus::engine_version() != NEXUS_VERSION) {
        std::cerr << "engine version mismatch\n";
        return 1;
    }
    std::cout << "smoke ok\n";
    return 0;
}
