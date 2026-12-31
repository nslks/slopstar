"""Keep invitations and connection descriptions in Redis, which holds them in memory only."""

import json

from redis import Redis

from slopstar_api.phones import Offer

ADDRESS = "phones:address"
INVITATION = "phones:invitation"
GUEST_COUNT = "phones:guests"
OFFERS = "phones:offers"

ADDRESS_SECONDS = 30
GUEST_SECONDS = 12 * 60 * 60
MESSAGE_SECONDS = 60


def _guest(guest_id: str) -> str:
    return f"phones:guest:{guest_id}"


def _answer(guest_id: str) -> str:
    return f"phones:answer:{guest_id}"


class RedisMailbox:
    def __init__(self, connection: Redis) -> None:
        self._redis = connection

    def _get(self, key: str) -> str | None:
        value = self._redis.get(key)
        return value.decode() if isinstance(value, bytes) else None

    def announce(self, address: str) -> None:
        self._redis.set(ADDRESS, address, ex=ADDRESS_SECONDS)

    def address(self) -> str | None:
        return self._get(ADDRESS)

    def set_invitation(self, token: str | None, seconds: int) -> None:
        with self._redis.pipeline() as pipeline:
            pipeline.delete(INVITATION, GUEST_COUNT)
            if token is not None:
                pipeline.set(INVITATION, token, ex=seconds)
            pipeline.execute()

    def invitation(self) -> str | None:
        return self._get(INVITATION)

    def count_guest(self) -> int:
        return int(str(self._redis.incr(GUEST_COUNT)))

    def add_guest(self, guest_id: str, secret: str) -> None:
        self._redis.set(_guest(guest_id), secret, ex=GUEST_SECONDS)

    def guest_secret(self, guest_id: str) -> str | None:
        return self._get(_guest(guest_id))

    def remove_guest(self, guest_id: str) -> None:
        self._redis.delete(_guest(guest_id), _answer(guest_id))

    def post_offer(self, offer: Offer) -> None:
        message = json.dumps([offer.guest_id, offer.description])
        with self._redis.pipeline() as pipeline:
            pipeline.rpush(OFFERS, message)
            pipeline.expire(OFFERS, MESSAGE_SECONDS)
            pipeline.execute()

    def take_offers(self) -> list[Offer]:
        with self._redis.pipeline() as pipeline:
            pipeline.lrange(OFFERS, 0, -1)
            pipeline.delete(OFFERS)
            messages, _ = pipeline.execute()
        return [Offer(*json.loads(message)) for message in messages]

    def post_answer(self, guest_id: str, description: str) -> None:
        self._redis.set(_answer(guest_id), description, ex=MESSAGE_SECONDS)

    def take_answer(self, guest_id: str) -> str | None:
        value = self._redis.getdel(_answer(guest_id))
        return value.decode() if isinstance(value, bytes) else None
