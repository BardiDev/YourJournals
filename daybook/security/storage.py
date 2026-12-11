"""Verify Windows EFS flags on the data directory and its descendants without following junctions."""
import os
import stat


def efs_status(folder):
    if os.name != 'nt':
        return 'unsupported'
    flags = set()
    stack = [folder]
    try:
        while stack:
            path = stack.pop()
            info = path.lstat()
            attrs = info.st_file_attributes
            if attrs & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                return 'unknown'
            flags.add(bool(attrs & stat.FILE_ATTRIBUTE_ENCRYPTED))
            if stat.S_ISDIR(info.st_mode):
                stack.extend(path.iterdir())
    except OSError:
        return 'unknown'
    if flags == {True}:
        return 'encrypted'
    return 'partial' if True in flags else 'plain'
