import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('Music')
export class Music {
  @PrimaryGeneratedColumn()
  uid: number;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ type: 'int' })
  year: number;

  @Column({ type: 'varchar' })
  artist: string;

  @Column({ type: 'varchar' })
  album: string;

  @Column({ type: 'varchar', nullable: true })
  originalSongName: string | null;

  @Column({ type: 'varchar' })
  filePath: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}
