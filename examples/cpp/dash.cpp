// Give the player a 25% speed bonus after collecting the first shard.
extern "C" double carol_get(int field);
extern "C" void carol_set(int field, double value);

extern "C" void carol_tick(double /*dt*/) {
    constexpr int speed = 4, score = 11;
    if (carol_get(score) > 0) carol_set(speed, carol_get(speed) * 1.25);
}
