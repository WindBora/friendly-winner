import type { NextConfig } from "next";

const [owner = "", repository = ""] =
  process.env.GITHUB_REPOSITORY?.split("/") ?? [];
const isUserOrOrganizationPage =
  repository.toLowerCase() === (owner + ".github.io").toLowerCase();
const inferredBasePath =
  process.env.GITHUB_ACTIONS === "true" &&
  repository &&
  !isUserOrOrganizationPage
    ? "/" + repository
    : "";
const configuredBasePath = process.env.PAGES_BASE_PATH;
const basePath =
  configuredBasePath === "/"
    ? ""
    : configuredBasePath || inferredBasePath;

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: {
    unoptimized: true
  }
};

export default nextConfig;
