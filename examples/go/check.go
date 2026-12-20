// Check the game scene before export. No additional Go dependencies.
package main

import (
    "encoding/json"
    "fmt"
    "log"
    "os"
)

func main() {
    path := "web/scene.json"
    if len(os.Args) > 1 {
        path = os.Args[1]
    }
    data, err := os.ReadFile(path)
    if err != nil {
        log.Fatal(err)
    }
    var scene struct {
        Name string
        Entities []struct {
            ID, Type string
            W, H float64
        }
    }
    if err := json.Unmarshal(data, &scene); err != nil {
        log.Fatal(err)
    }
    ids := make(map[string]bool)
    counts := make(map[string]int)
    for _, e := range scene.Entities {
        if e.ID == "" || ids[e.ID] || e.W <= 0 || e.H <= 0 {
            log.Fatalf("missing ID, duplicate ID, or non-positive dimensions for %q", e.ID)
        }
        ids[e.ID] = true
        counts[e.Type]++
    }
    if counts["player"] != 1 || counts["goal"] < 1 {
        log.Fatal("expected one player and at least one goal")
    }
    fmt.Printf("%s: %d entities, %d shards\n", scene.Name, len(ids), counts["shard"])
}
