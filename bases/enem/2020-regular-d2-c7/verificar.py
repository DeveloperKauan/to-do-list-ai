from pathlib import Path
import sys

if __name__ == "__main__":
    base = Path(__file__).resolve().parent
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(base.parent))
    from verificar_d2 import verificar_lote
    verificar_lote(base, [135, 157], anulacao_em_nota=True)
