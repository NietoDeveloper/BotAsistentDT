# Atajos para los motores. Requiere cmake + g++/clang++ (C++20) y Python >= 3.11.
CMAKE ?= cmake
PY ?= python3

.PHONY: all cpp cpp-asan py diff clean
all: cpp cpp-asan py diff

cpp:
	$(CMAKE) -S cpp -B cpp/build -DCMAKE_BUILD_TYPE=Release
	$(CMAKE) --build cpp/build -j
	ctest --test-dir cpp/build --output-on-failure

cpp-asan:
	$(CMAKE) -S cpp -B cpp/build-asan -DCMAKE_BUILD_TYPE=Debug -DENGINE_SANITIZE=ON
	$(CMAKE) --build cpp/build-asan -j
	ctest --test-dir cpp/build-asan --output-on-failure

py:
	cd python && $(PY) -m pip install -e '.[dev]' && ruff check . && ruff format --check . && mypy && pytest

diff: cpp
	$(PY) tests/differential.py cpp/build/bot-engine 3000

clean:
	rm -rf cpp/build cpp/build-asan python/.mypy_cache python/.ruff_cache python/.pytest_cache python/.hypothesis
