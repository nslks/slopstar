// Layout and rationale: docs/architecture/dependency-rules.md
const ENGINE = "^packages/game-engine/src/";

export default {
  forbidden: [
    {
      name: "no-cycles",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-unresolved",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "engine-stays-pure",
      comment: "The game engine depends on nothing outside itself.",
      severity: "error",
      from: { path: ENGINE, pathNot: "[.]test[.]ts$" },
      to: { pathNot: ENGINE },
    },
    {
      name: "web-domain-stays-pure",
      comment: "Rules in domain folders use their own folder, public contexts and the engine.",
      severity: "error",
      from: { path: "^apps/web/src/domains/([^/]+)/domain/", pathNot: "[.]test[.]tsx?$" },
      to: {
        pathNot: [
          "^apps/web/src/domains/$1/domain/",
          "^apps/web/src/domains/[^/]+/index[.]ts$",
          ENGINE,
        ],
      },
    },
    {
      name: "contexts-through-index",
      comment: "Import another context through its index.ts.",
      severity: "error",
      from: { path: "^apps/web/src/domains/([^/]+)/" },
      to: {
        path: "^apps/web/src/domains/",
        pathNot: ["^apps/web/src/domains/$1/", "^apps/web/src/domains/[^/]+/index[.]ts$"],
      },
    },
    {
      name: "app-uses-context-index",
      comment: "Code outside the contexts also uses their index.ts.",
      severity: "error",
      from: { path: "^apps/web/src/", pathNot: "^apps/web/src/domains/" },
      to: { path: "^apps/web/src/domains/", pathNot: "^apps/web/src/domains/[^/]+/index[.]ts$" },
    },
    {
      name: "packages-do-not-use-apps",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "/dist/" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "types", "default"],
      extensions: [".ts", ".tsx", ".js", ".json"],
    },
  },
};
