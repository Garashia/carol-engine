CXX ?= c++
CXXFLAGS ?= -O2 -g
override CXXFLAGS += -std=c++17 -Wall -Wextra -Wpedantic
SOURCES := $(wildcard src/*.cpp)
OBJECTS := $(SOURCES:src/%.cpp=build/%.o)

.PHONY: all check test clean serve
all: carol
carol: $(OBJECTS)
	$(CXX) $(LDFLAGS) $^ $(LDLIBS) -o $@
build/%.o: src/%.cpp
	@mkdir -p build
	$(CXX) $(CPPFLAGS) $(CXXFLAGS) -MMD -MP -c $< -o $@
-include $(OBJECTS:.o=.d)

serve: carol
	./carol serve
check: carol
	./carol check
test: check
	node tests/runtime.mjs
	node tests/behaviors.mjs
	node tests/world_tools.mjs
	python3 tests/control.py ./carol
	node tests/playtest_test.mjs ./carol
	python3 tests/core.py ./carol
	python3 tests/model.py ./carol
	python3 tests/world.py ./carol
	python3 tests/generator.py ./carol
	python3 tests/llm_transport.py ./carol
	python3 tests/scene_model.py ./carol
	node tests/discover.cjs ./carol
	python3 tests/local_model.py ./carol
	python3 tests/delegate.py ./carol
	bash tests/memory.sh ./carol
	bash tests/pipeline.sh ./carol
	bash tests/extensions.sh ./carol
	bash tests/publish.sh ./carol
clean:
	rm -rf build
	rm -f carol
