# Feasibility experiments

Each directory identifies its evidence, limitations and remaining tests. See [ADR 0010](../docs/adr/0010-compatibility.md).

- [YouTube feasibility](youtube/README.md) · [#17](https://github.com/nslks/slopstar/issues/17)
- [Song preparation](song-processing/README.md) · [#18](https://github.com/nslks/slopstar/issues/18)
- [Local model probe](model-probe/README.md) · [#18](https://github.com/nslks/slopstar/issues/18)
- [Pitch detection](pitch-detection/README.md) · [#52](https://github.com/nslks/slopstar/issues/52)
- [USB microphones](microphones/README.md) · [#52](https://github.com/nslks/slopstar/issues/52)

## Run record

Before reporting an executable experiment, add exact Docker build, run and cleanup commands to its README. Include required host interactions, revision, dependency versions, fixture permission, hardware, expected result, measured result, uncertainty and failure cases. Mark unavailable tests explicitly. Do not retain player recordings or publish protected media.

Keep experiments independently reproducible before the main application exists. Never import experimental modules into production. Review any proposed reuse for correctness, licensing, domain boundaries and test coverage.
