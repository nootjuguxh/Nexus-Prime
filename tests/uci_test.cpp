#include "chess/uci.hpp"

#include <iostream>
#include <string>

namespace {

int failures = 0;

void expect_equal(const std::string& actual, const std::string& expected,
                  const char* message) {
    if (actual != expected) {
        std::cerr << "FAIL " << message << ": got '" << actual
                  << "', expected '" << expected << "'\n";
        ++failures;
    }
}

}  // namespace

int main() {
    using namespace nexus;

    expect_equal(format_uci_score(123), "cp 123", "positive cp score");
    expect_equal(format_uci_score(-50), "cp -50", "negative cp score");
    expect_equal(format_uci_score(29999), "mate 1", "mate in 1");
    expect_equal(format_uci_score(29997), "mate 2", "mate in 2");
    expect_equal(format_uci_score(-29998), "mate -1", "mated in 1");
    expect_equal(format_uci_score(-29996), "mate -2", "mated in 2");

    if (failures == 0) {
        std::cout << "uci tests passed\n";
        return 0;
    }
    std::cerr << failures << " uci test(s) failed\n";
    return 1;
}
