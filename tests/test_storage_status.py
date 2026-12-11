"""Exercise EFS reporting with simulated metadata; no files are encrypted."""
import stat
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from daybook.security import storage


class StorageStatusTest(unittest.TestCase):
    def item(self, attrs, children=None):
        path = Mock()
        path.lstat.return_value = SimpleNamespace(st_mode=stat.S_IFDIR if children is not None else stat.S_IFREG,
                                                 st_file_attributes=attrs)
        if children is not None:
            path.iterdir.return_value = iter(children)
        return path

    @patch.object(storage.os, 'name', 'nt')
    def test_flags(self):
        encrypted = stat.FILE_ATTRIBUTE_ENCRYPTED
        self.assertEqual(storage.efs_status(self.item(encrypted, [self.item(encrypted)])), 'encrypted')
        self.assertEqual(storage.efs_status(self.item(encrypted, [self.item(0)])), 'partial')
        self.assertEqual(storage.efs_status(self.item(0, [self.item(0)])), 'plain')
        self.assertEqual(storage.efs_status(self.item(encrypted, [self.item(stat.FILE_ATTRIBUTE_REPARSE_POINT)])), 'unknown')
        missing = Mock()
        missing.lstat.side_effect = PermissionError()
        self.assertEqual(storage.efs_status(missing), 'unknown')

    @patch.object(storage.os, 'name', 'posix')
    def test_non_windows(self):
        self.assertEqual(storage.efs_status(None), 'unsupported')


if __name__ == '__main__':
    unittest.main()

