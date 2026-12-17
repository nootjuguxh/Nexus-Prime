#pragma once

#include <string_view>

namespace nexus {

/// Published engine name. The dashboard and UCI identity must use this spelling.
inline constexpr std::string_view engine_name() noexcept { return "NEXUS"; }

/// Version text from the VERSION file, injected by CMake as NEXUS_VERSION.
inline constexpr std::string_view engine_version() noexcept { return NEXUS_VERSION; }

}  // namespace nexus
