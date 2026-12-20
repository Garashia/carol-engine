-- The engine refreshes the base jump power at the start of every tick.
return function(frame, dt)
    frame.player.jump = frame.player.jump * 1.15
end
