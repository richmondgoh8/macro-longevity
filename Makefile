.DEFAULT_GOAL := run
.PHONY: run serve

PORT ?= 8081
HOST ?= 127.0.0.1

run:
	@printf 'Macro Longevity: http://%s:%s/\n' "$(HOST)" "$(PORT)"
	python3 -m http.server $(PORT) --bind $(HOST)

serve: run
