"""Launcher kept for backwards compatibility: `python server.py` == `python -m daybook`."""
from daybook.app import main

if __name__ == '__main__':
    main()
