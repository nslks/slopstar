"""Read public video titles from YouTube's oEmbed endpoint."""

import httpx
from pydantic import BaseModel, ValidationError

from slopstar_api.library._metadata import MetadataUnavailableError, VideoDescription

ENDPOINT = "https://www.youtube.com/oembed"


class _Answer(BaseModel):
    title: str
    author_name: str


class OEmbedMetadataSource:
    def __init__(self, transport: httpx.BaseTransport | None = None) -> None:
        self._client = httpx.Client(timeout=5, transport=transport)

    def describe(self, video_id: str) -> VideoDescription:
        params = {"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"}
        try:
            response = self._client.get(ENDPOINT, params=params)
            response.raise_for_status()
            answer = _Answer.model_validate_json(response.content)
        except (httpx.HTTPError, ValidationError) as error:
            raise MetadataUnavailableError(video_id) from error
        return VideoDescription(title=answer.title, channel=answer.author_name)
